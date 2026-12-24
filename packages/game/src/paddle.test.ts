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

test(
  "small depth adjustments keep their full travel, and a reversal cancels the push",
  () => {
    const paddle = createPaddle();
    const rest = paddle.pose.position.z;
    settle(paddle, 0, 3);
    expect(paddle.pose.position.z).toBeCloseTo(rest - 0.0033, 10);
    settle(paddle, 0, -3);
    expect(paddle.pose.position.z).toBeCloseTo(rest, 10);
    stepPaddle(paddle, { right: 0, forward: 120 });
    const depth = paddle.pose.position.z;
    expect(depth).toBeLessThan(rest);
    settle(paddle, 0, -4);
    expect(paddle.pose.position.z).toBeCloseTo(depth + 0.0044, 10);
  },
);

test("releasing capture clears queued forward motion before recapture", () => {
  const paddle = createPaddle();
  stepPaddle(paddle, { right: 0, forward: 90 });
  const depth = paddle.pose.position.z;
  stepPaddle(paddle, undefined);
  settle(paddle);
  expect(paddle.pose.position.z).toBe(depth);
});

test("manual switches keep the chosen face across reaches, strokes and recapture", () => {
  const paddle = createPaddle();
  expect(paddle.manual).toBe(false);
  stepPaddle(paddle, { right: 0, forward: 0, flip: true });
  expect(paddle.manual).toBe(true);
  expect(paddle.turn).toBeGreaterThan(0);
  expect(paddle.turn).toBeLessThan(0.1);
  settle(paddle, -400);
  expect(paddle.turn).toBe(1);
  settle(paddle, 0, 180);
  settle(paddle, 0, -180);
  stepPaddle(paddle, undefined);
  settle(paddle);
  expect(paddle.turn).toBe(1);
  stepPaddle(paddle, { right: 0, forward: 0, flip: true });
  settle(paddle, 800);
  expect(paddle.turn).toBe(0);
});

// Set up the cross-body tests 13 cm to the right of centre.
function besideElbow(): PaddleState {
  const paddle = createPaddle();
  settle(paddle, 104);
  return paddle;
}

test("manual takeover during an automatic turn switches from the visible face", () => {
  const paddle = besideElbow();
  stepPaddle(paddle, { right: 125, forward: 0 });
  stepPaddle(paddle, { right: 0, forward: 0 });
  expect(paddle.forehand).toBe(true);
  expect(paddle.turn).toBeLessThan(0.5);
  stepPaddle(paddle, { right: 0, forward: 0, flip: true });
  settle(paddle);
  expect(paddle.turn).toBe(1);
});

test("the forehand turns smoothly and small corrections retain the chosen face", () => {
  const paddle = besideElbow();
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
  // Return to the centre, then clear the ball on the left.
  settle(paddle, -152);
  expect(paddle.pose.position.x).toBeCloseTo(0, 10);
  expect(paddle.forehand).toBe(true);
  settle(paddle, -88);
  expect(paddle.forehand).toBe(false);
  expect(paddle.turn).toBe(0);
  expect(paddle.pose.yaw).toBeCloseTo(createPaddle().pose.yaw, 12);
});

test(
  "a diagonal push keeps either face through steering, then releases on a pullback",
  () => {
    for (const sign of [1, -1]) {
      const paddle = besideElbow();
      settle(paddle, sign === 1 ? 72 : 120);
      const chosen = paddle.forehand;
      expect(chosen).toBe(sign === -1);
      // Take both faces beyond the opposite switch point before pulling back.
      const duration = sign === 1 ? 18 : 46;
      for (let tick = 0; tick < duration; tick++) {
        stepPaddle(paddle, { right: sign * 7, forward: 22 });
        expect(paddle.forehand).toBe(chosen);
        expect(paddle.turn).toBe(Number(chosen));
      }
      expect(paddle.pose.position.z).toBeLessThan(-0.5);
      if (chosen)
        expect(paddle.pose.position.x).toBeLessThan(-0.1);
      else
        expect(paddle.pose.position.x).toBeGreaterThan(0.24);
      // Keep steering while the hand slows down. Tiny reversals are not recovery.
      stepPaddle(paddle, { right: sign * 10, forward: -2 });
      expect(paddle.forehand).toBe(chosen);
      settle(paddle, 0, -20);
      expect(paddle.turn).toBe(Number(!chosen));
    }
  },
);

test(
  "an extended blade waits for fresh sideways motion instead of flipping on a timer",
  () => {
    const paddle = besideElbow();
    settle(paddle, 144, 200);
    expect(paddle.pose.position.x).toBeGreaterThan(0.3);
    expect(paddle.turn).toBe(0);
    settle(paddle, 2);
    expect(paddle.turn).toBe(0);
    settle(paddle, 24);
    expect(paddle.turn).toBe(1);
  },
);

test("a push catches an incipient turn without freezing the blade edge-on", () => {
  const paddle = besideElbow();
  settle(paddle, 84);
  stepPaddle(paddle, { right: 12, forward: 0 });
  expect(paddle.turn).toBeGreaterThan(0);
  settle(paddle, 30, 95);
  expect(paddle.turn).toBe(0);
  expect(Math.cos(paddle.pose.yaw)).toBeGreaterThan(0.9);
});

test("a lateral reach with forward drift still selects the other face", () => {
  const paddle = besideElbow();
  for (let tick = 0; tick < 12; tick++)
    stepPaddle(paddle, { right: 14, forward: 4 });
  expect(paddle.forehand).toBe(true);
  settle(paddle);
  expect(paddle.turn).toBe(1);
});

test("small samples of a slower diagonal push add up before the face can turn", () => {
  const paddle = besideElbow();
  settle(paddle, 72);
  for (let tick = 0; tick < 36; tick++) {
    stepPaddle(paddle, { right: 3, forward: 3 });
    expect(paddle.turn).toBe(0);
  }
  expect(paddle.pose.position.x).toBeGreaterThan(0.34);
});

test("the reach limit cannot release a push when a sideways sweep shortens depth", () => {
  const paddle = besideElbow();
  stepPaddle(paddle, { right: 0, forward: 2000 });
  for (let tick = 0; tick < 7; tick++)
    stepPaddle(paddle, { right: 0, forward: 0 });
  const depth = paddle.pose.position.z;
  expect(depth).toBeLessThan(-0.63);
  for (let tick = 0; tick < 9; tick++)
    stepPaddle(paddle, { right: 28, forward: 0 });
  expect(paddle.pose.position.z - depth).toBeGreaterThan(0.03);
  expect(paddle.turn).toBe(0);
});

test("small opposing packets cancel without eating a steady lateral reach", () => {
  for (const amplitude of [1, 2, 4]) {
    const hand = createPaddle();
    const start = hand.pose.position.z;
    for (let i = 0; i < 120; i++)
      stepPaddle(hand, { right: i < 20 ? 8 : 0, forward: i % 2 ? amplitude : -amplitude });
    settle(hand);
    expect(hand.pose.position.z).toBeCloseTo(start, 6);
    expect(hand.pose.position.x).toBeCloseTo(0.2, 6);
  }
});
