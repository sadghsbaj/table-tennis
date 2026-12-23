import { createBallPreview } from "@table-tennis/game";
import { expect, test, vi } from "vitest";

import { createFixedStepClock } from "./fixed-step";

test(
  "the same five seconds produce 600 ticks and the same positions at different frame rates",
  () => {
    for (const fps of [30, 60, 120, 144, 240]) {
      const ball = createBallPreview();
      const step = vi.fn(ball.step);
      const clock = createFixedStepClock(step);
      const positions = [];
      for (let frame = 0; frame <= 5 * fps; frame++) {
        const alpha = clock.advance(1000 * frame / fps);
        expect(alpha).toBeGreaterThanOrEqual(0);
        expect(alpha).toBeLessThan(1);
        if (frame % fps === 0)
          positions.push(ball.sample(1));
      }
      expect(step).toHaveBeenCalledTimes(600);
      expect(positions).toEqual([0, 1, 0, -1, 0, 1]);
    }
  },
);

test("interpolates between completed steps without advancing the simulation", () => {
  const ball = createBallPreview();
  const clock = createFixedStepClock(ball.step);
  clock.advance(0);
  expect(ball.sample(clock.advance(12.5))).toBeCloseTo(0.5 / 120, 9);
  expect(ball.sample(clock.advance(15))).toBeCloseTo(0.8 / 120, 9);
  expect(ball.sample(1)).toBeCloseTo(1 / 120, 9);
});

test("uneven frame intervals preserve both the completed steps and the remainder", () => {
  const step = vi.fn();
  const clock = createFixedStepClock(step);
  clock.advance(0);
  for (const time of [4.1, 21.75, 38.5, 39, 114, 137.5, 198.125]) {
    clock.advance(time);
  }
  expect(clock.advance(212.5)).toBe(0.5);
  expect(step).toHaveBeenCalledTimes(25);
});

test("keeps the fraction across a pause and ignores time spent hidden", () => {
  const step = vi.fn();
  const clock = createFixedStepClock(step);
  clock.advance(1000);
  const fraction = clock.advance(1012.5);
  clock.pause();
  expect(clock.advance(61000)).toBe(fraction);
  expect(step).toHaveBeenCalledTimes(1);
  expect(clock.advance(61012.5)).toBe(0);
  expect(step).toHaveBeenCalledTimes(3);
});

test("bounds catch-up to twelve ticks and discards the backlog", () => {
  const step = vi.fn();
  const clock = createFixedStepClock(step);
  clock.advance(0);
  clock.advance(2000);
  expect(step).toHaveBeenCalledTimes(12);
  clock.advance(2000);
  clock.advance(2001);
  expect(step).toHaveBeenCalledTimes(12);
});
