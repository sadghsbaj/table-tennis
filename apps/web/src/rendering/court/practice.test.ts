import {
  BALL,
  BLADE,
  createPaddle,
  FOOTWORK,
  MACHINE_OUTLET,
  SIMULATION_HZ,
  styles,
  TABLE,
  type CourtContact,
  type PaddlePose,
} from "@table-tennis/game";
import { Box3, Quaternion, Vector3 } from "three";
import { expect, test } from "vitest";

import { InputBuffer } from "../../input/buffer";

import { disposeModel } from "./model";
import { paddleModel, poseBlade } from "./paddle";
import { createPractice, type Practice } from "./practice";
import { sampleFlight } from "./trajectory";

test(
  "the player's paddle finish never changes the contact geometry or another player's blade",
  () => {
    const paddle = paddleModel(false);
    const other = paddleModel(true);
    const reference = new Box3().setFromObject(paddle, true);
    const colors = new Set<number>();
    const otherColor = other.rubber.color.getHex();
    for (const style of styles.paddle) {
      paddle.refinish(style);
      const remote = paddleModel(true, false, style);
      colors.add(paddle.rubber.color.getHex());
      expect(remote.rubber.color.equals(paddle.rubber.color)).toBe(true);
      expect(new Box3().setFromObject(paddle, true)).toEqual(reference);
      expect(new Box3().setFromObject(remote, true)).toEqual(reference);
      expect(other.rubber.color.getHex()).toBe(otherColor);
      disposeModel(remote);
    }
    expect(colors.size).toBe(styles.paddle.length);
    disposeModel(paddle);
    disposeModel(other);
  },
);

test("Q and E have no effect on a central drive", () => {
  function drive(keys: string[]): CourtContact[] {
    const input = new InputBuffer();
    keys.forEach(
      (code, index) => input.push({ kind: "key", time: 5 + index * 100, code, down: true }),
    );
    input.push({ kind: "motion", time: 430, dx: 0, dy: 110 });
    for (let tick = 165; tick < 189; tick++)
      input.push({ kind: "motion", time: (tick + 0.5) * 1000 / SIMULATION_HZ, dx: 0, dy: -32 });
    let hits: CourtContact[] = [];
    const session = createPractice((path) => hits = path.contacts);
    session.setInput({
      step: (t) => input.consume(t),
      skipTo: (t) => input.skipTo(t),
      reset: () => input.clear(),
    });
    for (let ms = 0; ms < 2400; ms += 25)
      session.advance(ms);
    return hits;
  }
  const square = drive([]);
  expect(square.at(2)?.kind).toBe("table");
  expect(drive(["KeyQ"])).toEqual(square);
  expect(drive(["KeyE"])).toEqual(square);
  expect(drive(["KeyQ", "KeyE"])).toEqual(square);
});

test(
  "the practice log keeps ten local attempts including both sides of the alternating feed",
  () => {
    const input = new InputBuffer();
    const practice = createPractice(
      (_path, _time, _ready, _feed, review) => review.result(review.miss),
    );
    practice.restart(undefined, true);
    practice.setInput({
      step: (t) => input.consume(t),
      skipTo: (t) => input.skipTo(t),
      reset: () => input.clear(),
    });
    for (let ms = 0; ms < 30000; ms += 50)
      practice.advance(ms);
    const data = JSON.parse(practice.log.export());
    expect(data.attempts).toHaveLength(10);
    expect(data.attempts[0].start.machine.feed).toBe(3);
    expect(data.attempts[1].result).toContain("right of blade centre");
    expect(data.attempts[3].result).toContain("left of blade centre");
    expect(data.attempts[0].inputs).toHaveLength(300);
    expect(data.attempts[0].controls).toEqual({ block: true });
  },
);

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
      [4, 280, -111],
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
    let feed = 0;
    const practice = createPractice(
      (_, __, ___, number) => feed = number,
      (from, to, alpha) => {
        blade.lerpVectors(from.position, to.position, alpha);
        yaw = from.yaw + (to.yaw - from.yaw) * alpha;
      },
      (x, z) => {
        feet.set(x, 0, z);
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
      expect(blade.y).toBeLessThanOrEqual(rest.position.y);
      expect(blade.y).toBeGreaterThan(1);
    }
    expect(feet.x).toBe(-FOOTWORK.halfWidth);
    expect(feet.z).toBe(FOOTWORK.near);
    expect(yaw).toBe(0);
    const corner = feet.clone();
    practice.setPaused(false);
    for (let time = 1000; time <= 3600; time += 50)
      practice.advance(time);
    expect(feed).toBe(2);
    expect(feet).toEqual(corner);
    practice.restart();
    expect(feed).toBe(1);
    expect(feet).toEqual(initial);
    expect(yaw).toBe(0);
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

test("a full reach towards the bounce keeps the player's grip above the table", () => {
  const input = new InputBuffer();
  input.push({ kind: "key", time: 1, code: "KeyW", down: true });
  input.push({ kind: "flip", time: 30 });
  for (let tick = 100; tick < 117; tick++)
    input.push({ kind: "motion", time: (tick + 0.5) * 1000 / SIMULATION_HZ, dx: 0, dy: -65 });
  const paddle = paddleModel(false);
  const bounds = new Box3();
  let low = Infinity;
  const practice = createPractice(
    () => {},
    (from, to, alpha) => {
      poseBlade(paddle, from, to, alpha);
      low = Math.min(low, bounds.setFromObject(paddle, true).min.y);
    },
  );
  practice.setInput({
    step: (time) => input.consume(time),
    skipTo: (time) => input.skipTo(time),
    reset: () => input.clear(),
  });
  for (let frame = 0; frame < 360; frame++)
    practice.advance(frame * 1000 / 240);
  expect(paddle.position.z).toBeLessThan(0.9);
  expect(low).toBeGreaterThan(TABLE.height + 0.01);
  disposeModel(paddle);
});

test(
  "the toss interpolates through release and the partner clears the deck on low blocks",
  () => {
    const input = new InputBuffer();
    input.push({ kind: "key", time: 1, code: "KeyW", down: true });
    input.push({ kind: "key", time: 750, code: "KeyW", down: false });
    const paddle = paddleModel(true);
    const bounds = new Box3();
    const ball = new Vector3();
    let low = Infinity;
    let peak = 0;
    let closest = Infinity;
    let counters = 0;
    const practice = createPractice(
      (path, time) => {
        sampleFlight(path, time, ball);
        if (time < 0.05) {
          closest = Math.min(closest, ball.distanceTo(paddle.position));
          peak = Math.max(peak, ball.y);
        }
        counters = path.contacts.filter((hit) => hit.kind === "paddle" && hit.point.z < 0).length;
      },
      undefined,
      undefined,
      { block: true },
      (from, to, alpha) => {
        poseBlade(paddle, from, to, alpha);
        low = Math.min(low, bounds.setFromObject(paddle, true).min.y);
      },
    );
    practice.setInput({
      step: (time) => input.consume(time),
      skipTo: (time) => input.skipTo(time),
      reset: () => input.clear(),
    });
    for (let frame = 0; frame < 600; frame++)
      practice.advance(frame * 1000 / 240);
    expect(counters).toBe(1);
    expect(low).toBeGreaterThan(TABLE.height + 0.01);
    expect(peak).toBeCloseTo(MACHINE_OUTLET.y + 0.196, 3);
    expect(closest).toBeCloseTo(BALL.radius + BLADE.thickness / 2 + BLADE.rubberThickness, 4);
    disposeModel(paddle);
  },
);

test(
  "the same exchange renders identically at different frame rates with bounded history",
  () => {
    function rally(fps: number): {
      position: Vector3;
      partner: Vector3;
      returns: number;
      samples: number;
      contacts: number;
    } {
      const input = new InputBuffer();
      const view = {
        position: new Vector3(),
        partner: new Vector3(),
        returns: 0,
        samples: 0,
        contacts: 0,
      };
      const practice = createPractice(
        (path, time, _ready, _feed, _log, match) => {
          sampleFlight(path, time, view.position);
          view.returns = match?.returns ?? 0;
          view.samples = path.samples.length;
          view.contacts = path.contacts.length;
        },
        undefined,
        undefined,
        { block: true },
        (from, to, alpha) => view.partner.lerpVectors(from.position, to.position, alpha),
      );
      practice.setInput({
        step: (time) => input.consume(time),
        skipTo: (time) => input.skipTo(time),
        reset: () => input.clear(),
      });
      for (let frame = 0; frame < 6 * fps; frame++)
        practice.advance(1000 * frame / fps);
      practice.advance(6000);
      return view;
    }
    const reference = rally(120);
    expect(reference.returns).toBe(3);
    expect(reference.contacts).toBeLessThanOrEqual(8);
    expect(reference.samples).toBeLessThanOrEqual(16);
    for (const fps of [30, 60, 144, 240])
      expect(rally(fps)).toEqual(reference);
  },
);

test("rehearsal holds the partner and ball at the same fractional impact frame", () => {
  const ball = new Vector3();
  const partner = new Vector3();
  const practice = createPractice(
    (path, time) => sampleFlight(path, time, ball),
    undefined,
    undefined,
    { block: true },
    (from, to, alpha) => partner.lerpVectors(from.position, to.position, alpha),
  );
  for (let ms = 0; ms <= 750; ms += 25)
    practice.advance(ms);
  practice.advance(753);
  const before = [ball.clone(), partner.clone()];
  practice.setPaused(true);
  practice.advance(800);
  practice.advance(850);
  expect([ball, partner]).toEqual(before);
  practice.setPaused(false);
  practice.advance(1300);
  expect([ball, partner]).toEqual(before);
  practice.advance(1308);
  expect(ball).not.toEqual(before[0]);
  expect(partner).not.toEqual(before[1]);
});

test(
  "a paused toss resumes with one audible contact and identical bounces across render rates",
  () => {
    function replay(fps: number): CourtContact[] {
      const ball = new Vector3();
      const impacts: CourtContact[] = [];
      const input = new InputBuffer();
      const practice = createPractice(
        (path, time) => sampleFlight(path, time, ball),
        undefined,
        undefined,
        { block: true },
        () => {},
        "player",
      );
      practice.setInput({
        step: (time) => input.consume(time),
        skipTo: (time) => input.skipTo(time),
        reset: () => input.clear(),
      });
      practice.setImpactListener((hit) => {
        if (hit === "feed")
          throw new Error("Machine sound during serve");
        impacts.push(hit);
      });
      input.push({ time: 20, kind: "primary", down: true });
      input.push({ time: 30, kind: "primary", down: false });
      input.push({ time: 180, kind: "motion", dx: 32, dy: -110 });
      for (let frame = 0; frame < fps / 2; frame++)
        practice.advance(frame * 1000 / fps);
      practice.advance(500);
      const before = ball.clone();
      practice.setPaused(true);
      input.push({ time: 510, kind: "motion", dx: 160, dy: -300 });
      for (let frame = 0; frame <= fps; frame++)
        practice.advance(500 + frame * 1000 / fps);
      expect(ball).toEqual(before);
      expect(impacts).toHaveLength(0);
      practice.setPaused(false);
      for (let frame = 0; frame <= fps; frame++)
        practice.advance(1500 + frame * 1000 / fps);
      return impacts;
    }
    const reference = replay(120);
    expect(reference.map((hit) => hit.kind)).toEqual(["paddle", "table", "table", "paddle"]);
    for (const fps of [30, 60, 144, 240])
      expect(replay(fps)).toEqual(reference);
  },
);

test(
  "game point finishes the opponent animation without advancing the game or the ball",
  () => {
    let gameAge = 0;
    let animationAge = 0;
    let draws = 0;
    let ended = false;
    const practice = createPractice(
      () => draws++,
      undefined,
      undefined,
      { block: true },
      (_from, _to, _alpha, training, age) => {
        gameAge = training.age;
        animationAge = age;
        ended = !!training.match?.winner;
      },
      undefined,
      { difficulty: "Hard", first: "player" },
    );
    practice.setInput({
      step: () => ({
        movement: { right: 1, forward: 0 },
        paddle: { right: 0, forward: 0 },
        primary: { pressed: true, held: false, released: true },
      }),
      skipTo: () => {},
      reset: () => {},
    });
    let now = 0;
    while (!ended && now < 45000) {
      practice.advance(now);
      now += 50;
    }
    expect(ended).toBe(true);
    const last = gameAge;
    const count = draws;
    practice.setPaused(true);
    for (let i = 0; i <= 16; i++)
      practice.advance(now + i * 50);
    expect(animationAge).toBeCloseTo(last + 0.8 * SIMULATION_HZ);
    expect(gameAge).toBe(last);
    expect(draws).toBe(count);
    practice.restart();
    expect(ended).toBe(false);
    expect(gameAge).toBe(0);
  },
);

test("a menu pause freezes footwork and changing flip mode preserves the feed", () => {
  let manual = false;
  let frames = 0;
  let time = 0;
  const practice = createPractice(
    (_, age) => time = age,
    undefined,
    (_x, _z, locked) => {
      manual = locked;
      frames++;
    },
  );
  for (let ms = 0; ms <= 1200; ms += 50)
    practice.advance(ms);
  const elapsed = time;
  const count = frames;
  practice.setPaused(true, false);
  practice.setAutomatic(false);
  practice.advance(1300);
  practice.advance(7000);
  expect(frames).toBe(count);
  practice.setPaused(false, false);
  practice.advance(8000);
  expect(time).toBe(elapsed);
  expect(manual).toBe(true);
  practice.setAutomatic(true);
  practice.advance(8100);
  expect(manual).toBe(false);
  expect(time).toBeGreaterThan(elapsed);
});

test(
  "doubles emits one paddle sound and one trace contact per return across frame rates",
  () => {
    for (const fps of [30, 144]) {
      const input = new InputBuffer();
      let mateX = 0;
      let closest = Infinity;
      const practice = createPractice(
        () => undefined,
        undefined,
        undefined,
        { block: true },
        undefined,
        undefined,
        undefined,
        (_, to) => {
          mateX = to.position.x;
          closest = Math.min(closest, Math.abs(mateX));
        },
      );
      practice.setInput({
        step: (time) => input.consume(time),
        skipTo: (time) => input.skipTo(time),
        reset: () => input.clear(),
      });
      const sounds: string[] = [];
      practice.setImpactListener((hit) => {
        if (hit !== "feed" && hit.kind === "paddle" && hit.seat)
          sounds.push(hit.seat);
      });
      for (let frame = 0; frame < 4.5 * fps; frame++)
        practice.advance(frame * 1000 / fps);
      expect(sounds).toEqual(["home:1", "home:2"]);
      expect(closest).toBeLessThan(0.06);
      expect(mateX).toBeGreaterThan(0.28);
      expect(JSON.parse(practice.log.export())).toMatchObject({
        attempts: [
          { contact: { seat: "home:1", feed: 1 } },
          { contact: practice.doubles?.lastHit },
        ],
      });
      practice.restart();
      expect(practice.doubles?.lastHit).toBeUndefined();
      expect(mateX).toBeGreaterThan(0.3);
    }
  },
);

test("doubles keeps the same ball and contacts across frame rates and a pause", () => {
  function run(frame: number): Practice {
    const practice = createPractice(
      () => undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { drawTeam: () => undefined },
    );
    const input = new InputBuffer();
    practice.setInput({
      step: (t) => input.consume(t),
      skipTo: (t) => input.skipTo(t),
      reset: () => input.clear(),
    });
    for (let time = 0; time <= 4500; time += frame)
      practice.advance(time);
    const before = structuredClone(practice.team);
    practice.setPaused(true);
    practice.advance(9500);
    expect(practice.team).toEqual(before);
    practice.setPaused(false);
    for (let time = 10000; time <= 15000; time += frame)
      practice.advance(time);
    return practice;
  }
  const slow = run(50);
  const fast = run(10);
  expect(slow.team?.best).toBeGreaterThan(3);
  expect(slow.team).toEqual(fast.team);
});
