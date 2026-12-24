import { MACHINE_OUTLET } from "@table-tennis/game";
import { Quaternion, Vector3 } from "three";
import { expect, test } from "vitest";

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

test(
  "the ball and cue repeat across render rates, including the first frame after reload",
  () => {
    function replay(fps: number): number[][] {
      const { practice, view } = session();
      const frames: number[][] = [];
      for (let frame = 0; frame <= 4.5 * fps; frame++) {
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
