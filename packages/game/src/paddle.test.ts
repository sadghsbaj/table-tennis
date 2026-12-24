import { expect, test } from "vitest";

import { createPaddle, stepPaddle, type PaddleState } from "./paddle";
import { SIMULATION_HZ, TABLE } from "./world";

function settle(paddle: PaddleState, right = 0, forward = 0): void {
  stepPaddle(paddle, { right, forward });
  for (let tick = 0; tick < SIMULATION_HZ / 2; tick++)
    stepPaddle(paddle, { right: 0, forward: 0 });
}

test("small motions respond in one tick, settle without drift and preserve depth", () => {
  const paddle = createPaddle();
  const rest = paddle.pose;
  stepPaddle(paddle, { right: -8, forward: 0 });
  expect(paddle.pose.position.x).toBeLessThan(rest.position.x);
  expect(paddle.pose.position.z).toBe(rest.position.z);
  expect(paddle.lean.lateral).toBeLessThan(0);
  settle(paddle);
  expect(paddle.pose.position.x).toBeCloseTo(rest.position.x - 0.01, 10);
  expect(paddle.lean.lateral).toBe(0);
  const pose = paddle.pose;
  settle(paddle);
  expect(paddle.pose).toEqual(pose);
});

test("moving into the table lifts and closes the blade and limits diagonal reach", () => {
  const paddle = createPaddle();
  const rest = paddle.pose;
  settle(paddle, 0, 1000);
  const extended = paddle.pose;
  expect(extended.position.z).toBeLessThan(rest.position.z);
  expect(extended.position.y).toBeGreaterThan(rest.position.y);
  expect(extended.pitch).toBeLessThan(rest.pitch);
  expect(extended.roll).toBeGreaterThan(rest.roll);
  settle(paddle, -1000, 1000);
  expect(paddle.pose.position.z).toBeGreaterThan(extended.position.z);
  settle(paddle, 0, -1000);
  expect(paddle.pose.position.y - TABLE.height).toBeGreaterThan(0.18);
  expect(paddle.pose.pitch).toBeGreaterThan(rest.pitch);
});

test("a fast flick is bounded and reverses immediately, even at the reach limit", () => {
  const paddle = createPaddle();
  const start = paddle.pose.position;
  stepPaddle(paddle, { right: 5000, forward: 5000 });
  const next = paddle.pose.position;
  expect(Math.hypot(next.x - start.x, next.z - start.z)).toBeLessThan(0.067);
  stepPaddle(paddle, { right: -3, forward: -3 });
  expect(paddle.pose.position.x).toBeLessThan(next.x);
  expect(paddle.pose.position.z).toBeGreaterThan(next.z);
  settle(paddle, 5000);
  const limit = paddle.pose.position.x;
  expect(limit).toBeLessThan(TABLE.width / 2);
  stepPaddle(paddle, { right: -1, forward: 0 });
  expect(paddle.pose.position.x).toBeLessThan(limit);
});

test("the forehand turns smoothly and small corrections retain the chosen face", () => {
  const paddle = createPaddle();
  settle(paddle, 48);
  expect(paddle.forehand).toBe(false);
  for (let tick = 0; tick < 25; tick++) {
    const yaw = paddle.pose.yaw;
    stepPaddle(paddle, { right: tick === 0 ? 80 : 0, forward: 0 });
    expect(Math.abs(paddle.pose.yaw - yaw)).toBeLessThan(0.28);
  }
  expect(paddle.turn).toBe(1);
  settle(paddle, -80);
  expect(paddle.forehand).toBe(true);
  expect(Math.cos(paddle.pose.yaw)).toBeLessThan(-0.9);
  settle(paddle, -48);
  expect(paddle.forehand).toBe(false);
  expect(paddle.turn).toBe(0);
  expect(paddle.pose.yaw).toBeCloseTo(createPaddle().pose.yaw, 12);
});
