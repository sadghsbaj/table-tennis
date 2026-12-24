import { expect, test } from "vitest";
import type { TickInput } from "@table-tennis/game";

import { createFixedStepClock } from "../fixed-step";

import { InputBuffer } from "./buffer";

type Sample = Parameters<InputBuffer["push"]>[0];

test(
  "stance taps survive a quick release and do not repeat or change the movement axes",
  () => {
    const buffer = new InputBuffer();
    buffer.push({ kind: "key", time: 1, code: "KeyA", down: true });
    buffer.push({ kind: "key", time: 2, code: "KeyQ", down: true });
    buffer.push({ kind: "key", time: 3, code: "KeyQ", down: false });
    const tap = buffer.consume(8);
    expect(tap.turn).toBe(-1);
    expect(tap.movement).toEqual({ right: -1, forward: 0 });
    buffer.push({ kind: "key", time: 9, code: "KeyE", down: true });
    expect(buffer.consume(16).turn).toBe(1);
    buffer.push({ kind: "key", time: 19, code: "KeyE", down: true });
    expect(buffer.consume(24).turn).toBeUndefined();
  },
);

function replay(fps: number): TickInput[] {
  const events: Sample[] = [
    { time: 1, kind: "key", code: "KeyW", down: true },
    { time: 3, kind: "flip" },
    { time: 2, kind: "motion", dx: 4, dy: -2 },
    { time: 1000 / 120, kind: "motion", dx: 2, dy: -3 },
    { time: 9, kind: "motion", dx: -6, dy: 5 },
    { time: 10, kind: "primary", down: true },
    { time: 12, kind: "primary", down: false },
    { time: 25, kind: "key", code: "KeyW", down: false },
    { time: 800, kind: "key", code: "ArrowLeft", down: true },
  ];
  const ticks: TickInput[] = [];
  const buffer = new InputBuffer();
  const clock = createFixedStepClock((end) => ticks.push(buffer.consume(end)));
  for (let frame = 0; frame <= fps; frame++) {
    const now = 1000 * frame / fps;
    while (events[0] && events[0].time <= now) {
      buffer.push(events[0]);
      events.shift();
    }
    clock.advance(now);
  }
  return ticks;
}

test("a reversal and a short tap survive zero and multiple steps per frame", () => {
  const ticks = replay(30);
  expect(ticks).toHaveLength(120);
  expect(ticks[0]?.paddle).toEqual({ right: 6, forward: 5, flip: true });
  expect(ticks[1]).toEqual({
    movement: { right: 0, forward: 1 },
    paddle: { right: -6, forward: -5 },
    primary: { held: false, pressed: true, released: true },
  });
  expect(ticks[2]).toEqual(new InputBuffer().consume(0));
  expect(ticks[95]?.movement.right).toBe(-1);
  for (const fps of [60, 120, 144, 240])
    expect(replay(fps)).toEqual(ticks);
});

test("aliases share one axis, opposing directions cancel and diagonals are capped", () => {
  const buffer = new InputBuffer();
  for (const code of ["KeyA", "ArrowLeft", "ArrowRight", "KeyW"])
    buffer.push({ time: 1, kind: "key", code, down: true });
  expect(buffer.consume(1).movement).toEqual({ right: 0, forward: 1 });
  for (const code of ["KeyA", "ArrowRight"])
    buffer.push({ time: 2, kind: "key", code, down: false });
  const { right, forward } = buffer.consume(2).movement;
  expect(right).toBeCloseTo(-Math.SQRT1_2);
  expect(forward).toBeCloseTo(Math.SQRT1_2);
});

test("a stall keeps held controls but drops stale motion and button edges", () => {
  const buffer = new InputBuffer();
  const ticks: TickInput[] = [];
  const clock = createFixedStepClock(
    (end) => ticks.push(buffer.consume(end)),
    (time) => buffer.skipTo(time),
  );
  clock.advance(1000);
  buffer.push({ time: 1100, kind: "key", code: "KeyD", down: true });
  buffer.push({ time: 1200, kind: "primary", down: true });
  buffer.push({ time: 1500, kind: "flip" });
  buffer.push({ time: 1905, kind: "motion", dx: 7, dy: 2 });
  buffer.push({ time: 1600, kind: "motion", dx: 200, dy: 50 });
  clock.advance(2000);
  expect(ticks).toHaveLength(12);
  expect(ticks[0]).toEqual({
    movement: { right: 1, forward: 0 },
    paddle: { right: 7, forward: -2 },
    primary: { held: true, pressed: false, released: false },
  });
  buffer.push({ time: 2001, kind: "motion", dx: 10, dy: 10 });
  buffer.clear();
  expect(buffer.consume(2010)).toEqual(new InputBuffer().consume(0));
});
