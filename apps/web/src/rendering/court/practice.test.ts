import { createPaddle, FOOTWORK, MACHINE_OUTLET, type PaddlePose } from "@table-tennis/game";
import { Quaternion, Vector3 } from "three";
import { expect, test } from "vitest";

import { InputBuffer } from "../../input/buffer";

import { createPractice, type Practice } from "./practice";
import { sampleFlight } from "./trajectory";

function session(): {
  practice: Practice;
  view: { position: Vector3; spin: Quaternion; ready: number; feed: number };
} {
  const view = { position: new Vector3(), spin: new Quaternion(), ready: 0, feed: 0 };
  const practice = createPractice((path, time, ready, feed) => {
    sampleFlight(path, time, view.position, view.spin);
    view.ready = ready;
    view.feed = feed;
  });
  return { practice, view };
}

test("the same input moves the paddle identically at different render rates", () => {
  function replay(fps: number): PaddlePose[] {
    const poses: PaddlePose[] = [];
    const input = new InputBuffer();
    const samples = [
      [4, 176, -111],
      [296, -384, 46], // Move beyond the left edge of the overlap.
      [770, 140, 12],
      [1040, 198, -162], // Cross the forehand threshold during a backhand push.
      [1352, 0, 24], // Pull back to release the face.
    ] as const;
    for (const [time, dx, dy] of samples)
      input.push({ kind: "motion", time, dx, dy });
    let latest = createPaddle().pose;
    const practice = createPractice(() => {}, (_, pose) => latest = pose);
    practice.setInput({
      step: (time) => input.consume(time),
      skipTo: (time) => input.skipTo(time),
      reset: () => input.clear(),
    });
    for (let frame = 0; frame <= 2 * fps; frame++) {
      practice.advance(1000 * frame / fps);
      if (frame % (fps / 6) === 0)
        poses.push(latest);
    }
    return poses;
  }
  const reference = replay(120);
  expect(reference.at(1)?.yaw).toBeLessThan(-2);
  expect(reference.at(6)?.yaw).toBeGreaterThan(-0.3);
  expect(reference.at(8)?.position.x).toBeGreaterThan(0.24);
  expect(reference.at(8)?.yaw).toBeGreaterThan(-0.3);
  expect(reference.at(-1)?.yaw).toBeLessThan(-2);
  for (const fps of [30, 60, 144, 240])
    expect(replay(fps)).toEqual(reference);
});

test(
  "footwork moves the view and blade together, including between ticks and during pause",
  () => {
    const input = new InputBuffer();
    const rest = createPaddle().pose;
    const blade = new Vector3();
    const feet = new Vector3();
    let yaw = 0;
    let viewYaw = 0;
    let feed = 0;
    const practice = createPractice(
      (_, __, ___, number) => feed = number,
      (from, to, alpha) => {
        blade.lerpVectors(from.position, to.position, alpha);
        yaw = from.yaw + (to.yaw - from.yaw) * alpha;
      },
      (x, z, _, angle) => {
        feet.set(x, 0, z);
        viewYaw = angle;
      },
    );
    practice.setInput({
      step: (time) => input.consume(time),
      skipTo: (time) => input.skipTo(time),
      reset: () => input.clear(),
    });
    const initial = feet.clone();
    practice.setPaused(true);
    for (const code of ["KeyW", "ArrowLeft"]) {
      input.push({ kind: "key", time: 12, code, down: true });
      input.push({ kind: "key", time: 940, code, down: false });
    }
    for (let time = 0; time <= 1000; time += 20) {
      practice.advance(time);
      const local = blade.clone().sub(feet).applyAxisAngle(new Vector3(0, 1, 0), -yaw);
      expect(local.x).toBeCloseTo(rest.position.x, 5);
      expect(local.z).toBeCloseTo(rest.position.z, 5);
      expect(viewYaw).toBeGreaterThanOrEqual(yaw);
      expect(blade.y).toBeLessThanOrEqual(rest.position.y);
      expect(blade.y).toBeGreaterThan(1);
    }
    expect(feet.x).toBe(-FOOTWORK.halfWidth);
    expect(feet.z).toBe(FOOTWORK.near);
    expect(yaw).toBeLessThan(-0.26);
    expect(yaw).toBeGreaterThan(-0.30);
    expect(viewYaw).toBeLessThan(-0.17);
    const corner = feet.clone();
    practice.setPaused(false);
    for (let time = 1000; time <= 3600; time += 50)
      practice.advance(time);
    expect(feed).toBe(2);
    expect(feet).toEqual(corner);
    expect(viewYaw).toBeCloseTo(0.8 * yaw, 4);
    practice.restart();
    expect(feed).toBe(1);
    expect(feet).toEqual(initial);
    expect(yaw).toBe(0);
    expect(viewYaw).toBe(0);
    expect(blade.z - feet.z).toBeCloseTo(rest.position.z, 10);
  },
);

test("the paddle can rehearse over a frozen feed and resets independently of capture", () => {
  const input = new InputBuffer();
  let latest = createPaddle().pose;
  let ballTime = 0;
  const practice = createPractice((_, time) => ballTime = time, (_, pose) => latest = pose);
  practice.setInput({
    step: (time) => input.consume(time),
    skipTo: (time) => input.skipTo(time),
    reset: () => input.clear(),
  });
  for (let frame = 0; frame <= 20; frame++)
    practice.advance(50 * frame);
  const frozen = ballTime;
  expect(frozen).toBeGreaterThan(0);
  practice.setPaused(true);
  const rest = latest;
  input.push({ kind: "motion", dx: -160, dy: -75, time: 1020 });
  for (let frame = 20; frame <= 30; frame++)
    practice.advance(50 * frame);
  expect(ballTime).toBe(frozen);
  expect(latest.position.x).toBeLessThan(0);
  expect(latest.position.z).toBeLessThan(rest.position.z);
  practice.setPaused(false);
  practice.advance(1500);
  expect(ballTime).toBe(frozen);
  practice.advance(1550);
  expect(ballTime).toBeCloseTo(frozen + 0.05, 10);
  practice.restart();
  expect(latest).toEqual(rest);
  expect(ballTime).toBe(0);
});

test(
  "the ball and cue repeat across render rates, including the first frame after reload",
  () => {
    function replay(fps: number): number[][] {
      const { practice, view } = session();
      const frames: number[][] = [];
      for (let frame = 0; frame <= 5 * fps; frame++) {
        practice.advance(1000 * frame / fps);
        if (frame % (fps / 6) === 0)
          frames.push([view.feed, view.ready, ...view.position.toArray(), ...view.spin.toArray()]);
      }
      expect(view.feed).toBe(3);
      expect(view.position).toMatchObject(MACHINE_OUTLET);
      expect(view.spin).toEqual(new Quaternion());
      return frames;
    }
    const reference = replay(120);
    for (const fps of [30, 60, 144, 240])
      expect(replay(fps)).toEqual(reference);
  },
);

test(
  "pause and suspension keep the fractional tick and restart restores the first cue",
  () => {
    const { practice, view } = session();
    for (let time = 0; time <= 1400; time += 50)
      practice.advance(time);
    practice.advance(1403);
    const position = view.position.clone();
    const spin = view.spin.clone();
    expect(position.z).toBeGreaterThan(1);
    expect(spin).not.toEqual(new Quaternion());
    practice.setPaused(true);
    practice.advance(5000);
    practice.setPaused(false);
    practice.advance(8000);
    practice.suspend();
    practice.advance(16000);
    expect(view.position).toEqual(position);
    expect(view.spin).toEqual(spin);
    practice.advance(16001);
    expect(view.position.z).toBeGreaterThan(position.z);
    practice.setPaused(true);
    practice.restart();
    expect(view.position).toMatchObject(MACHINE_OUTLET);
    expect(view.spin).toEqual(new Quaternion());
    expect(view.ready).toBe(0);
    practice.advance(18000);
    practice.advance(18100);
    expect(view.ready).toBeGreaterThan(0);
  },
);
