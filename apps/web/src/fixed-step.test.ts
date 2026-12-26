import {
  createBallPreview,
  SIMULATION_HZ,
  stepCourtFlight,
  stepFreeFlight,
  type BallState,
} from "@table-tennis/game";
import { expect, test, vi } from "vitest";

import { createFixedStepClock } from "./fixed-step";

test("the same half-second flight is identical at different render rates", () => {
  function replay(fps: number): BallState {
    const ball = {
      position: { x: 0.3, y: 1.1, z: 1.2 },
      velocity: { x: -0.5, y: 2, z: -4 },
      angularVelocity: { x: -120, y: 75, z: 15 },
    };
    const clock = createFixedStepClock(() => stepFreeFlight(ball));
    for (let frame = 0; frame <= fps / 2; frame++)
      clock.advance(1000 * frame / fps);
    return ball;
  }
  const reference = replay(120);
  expect(reference.angularVelocity.x).toBeCloseTo(-120 * Math.exp(-0.04), 10);
  for (const fps of [30, 60, 144, 240])
    expect(replay(fps)).toEqual(reference);
});

test("the bounce and the outgoing shot are identical at different render rates", () => {
  function replay(fps: number): { contacts: number[]; ball: BallState } {
    const ball = {
      position: { x: 0.3, y: 1.1, z: 1.15 },
      velocity: { x: -0.5, y: 1.5, z: -4 },
      angularVelocity: { x: -250, y: 75, z: 15 },
    };
    const contacts: number[] = [];
    const clock = createFixedStepClock((end) => {
      for (const bounce of stepCourtFlight(ball))
        contacts.push(end - 1000 / SIMULATION_HZ + bounce.time * 1000);
    });
    for (let frame = 0; frame <= fps * 2 / 3; frame++)
      clock.advance(1000 * frame / fps);
    return { contacts, ball };
  }
  const reference = replay(120);
  expect(reference.contacts).toHaveLength(1);
  for (const fps of [30, 60, 144, 240])
    expect(replay(fps)).toEqual(reference);
});

test(
  "the same five seconds produce 600 ticks and the same positions at different frame rates",
  () => {
    for (const fps of [30, 60, 120, 144, 240]) {
      const preview = createBallPreview("singles");
      const step = vi.fn(preview.step);
      const clock = createFixedStepClock(step);
      const positions = [];
      for (let frame = 0; frame <= 5 * fps; frame++) {
        const alpha = clock.advance(1000 * frame / fps);
        expect(alpha).toBeGreaterThanOrEqual(0);
        expect(alpha).toBeLessThan(1);
        if (frame % fps === 0)
          positions.push(preview.state.ball.position.x);
      }
      expect(step).toHaveBeenCalledTimes(600);
      expect(preview.state.tick).toBe(600);
      expect(positions).toEqual([0, 0.7625, 0, -0.7625, 0, 0.7625]);
    }
  },
);

test("interpolates between completed steps without advancing the simulation", () => {
  const preview = createBallPreview("singles");
  const clock = createFixedStepClock(preview.step);
  clock.advance(0);
  expect(preview.sampleX(clock.advance(12.5))).toBeCloseTo(0.5 * 0.7625 / 120, 9);
  expect(preview.sampleX(clock.advance(15))).toBeCloseTo(0.8 * 0.7625 / 120, 9);
  expect(preview.state.ball.position.x).toBeCloseTo(0.7625 / 120, 9);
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

test("tick deadlines stay on the browser timeline across a pause and stall", () => {
  const deadlines: number[] = [];
  const skip = vi.fn();
  const clock = createFixedStepClock((end) => deadlines.push(end), skip);
  clock.advance(1000);
  clock.advance(1012.5);
  clock.pause();
  clock.advance(6012.5);
  clock.advance(6025);
  expect(deadlines).toEqual([1000 + 1000 / 120, 6000 + 2000 / 120, 6025]);
  expect(skip).not.toHaveBeenCalled();
  clock.advance(7025);
  expect(skip).toHaveBeenCalledExactlyOnceWith(6925);
  expect(deadlines.at(-1)).toBe(7025);
});

test("a paced clock still consumes mouse inputs at their wall time", () => {
  const deadlines: number[] = [];
  const clock = createFixedStepClock((end) => deadlines.push(end));
  clock.advance(0);
  for (let frame = 1; frame <= 60; frame++)
    clock.advance(frame * 1000 / 60, 0.95);
  expect(deadlines).toHaveLength(114);
  expect(deadlines[0]).toBeCloseTo(1000 / 114, 6);
  expect(deadlines.at(-1)).toBeCloseTo(1000, 6);
  clock.advance(1010);
  expect(deadlines.at(-1)).toBeCloseTo(1000 + 1000 / 120, 6);
});
