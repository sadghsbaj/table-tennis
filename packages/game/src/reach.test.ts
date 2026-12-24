import { expect, test } from "vitest";

import {
  createPaddle,
  placePaddle,
  SIMULATION_HZ,
  stepReach,
  type BallState,
  type PaddleState,
} from "./index";

function hand(shoulder = 0): {
  assist: PaddleState["assist"];
  ball: BallState;
  tick(active?: boolean): void;
} {
  const { pose, assist } = createPaddle();
  const feet = { x: 0, y: 0, z: 1.87 };
  let from = placePaddle(pose, feet);
  const ball = {
    position: { x: -0.10, y: from.position.y, z: from.position.z - 0.35 },
    velocity: { x: 0, y: 0.5, z: 3 },
    angularVelocity: { x: 0, y: 0, z: 0 },
  };
  function tick(active = true): void {
    const to = placePaddle(pose, feet);
    const previous = { ...assist };
    stepReach(assist, { from, to }, active ? ball : undefined, undefined, shoulder);
    expect(to.position.z).toBe(from.position.z);
    expect(to.position.x).toBeCloseTo(pose.position.x + assist.x, 10);
    expect(to.position.y).toBeCloseTo(pose.position.y + assist.y, 10);
    expect(Math.hypot(assist.x, assist.y)).toBeLessThanOrEqual(0.135001);
    expect(Math.hypot(assist.x - previous.x, assist.y - previous.y)).toBeLessThan(0.013);
    from = to;
    ball.position.z += ball.velocity.z / SIMULATION_HZ;
  }
  return { assist, ball, tick };
}

test(
  "a near miss gets a visible adjustment that settles before contact and fades after",
  () => {
    const { assist, ball, tick } = hand();
    const velocity = { ...ball.velocity };
    for (let i = 0; i < 10; i++)
      tick();
    expect(assist.x).toBeLessThan(-0.05);
    const held = { ...assist };
    for (let i = 0; i < 5; i++)
      tick();
    expect(assist).toEqual(held);
    expect(ball.velocity).toEqual(velocity);
    for (let i = 0; i < 45; i++)
      tick(false);
    expect(assist).toEqual({ x: 0, y: 0 });
  },
);

test("the correction ignores centred, distant, receding and inactive balls", () => {
  const { assist, ball, tick } = hand();
  tick(false);
  expect(assist.x).toBe(0);
  ball.position.x = 0;
  tick();
  expect(assist.y).toBe(0);
  ball.position.x = -0.26;
  tick();
  expect(assist.x).toBe(0);
  ball.position.x = -0.10;
  ball.velocity.z = -3;
  tick();
  expect(assist.x).toBe(0);
});

test("at full stretch a close ball still needs footwork", () => {
  const { assist, tick } = hand(0.5);
  for (let i = 0; i < 10; i++)
    tick();
  expect(assist.x).toBe(0);
});

test("the hand lifts into a high ball without changing the ball or reach depth", () => {
  const { assist, ball, tick } = hand();
  ball.position.x = 0;
  ball.position.y += 0.13;
  for (let i = 0; i < 10; i++)
    tick();
  expect(assist.x).toBe(0);
  expect(assist.y).toBeGreaterThan(0.07);
});
