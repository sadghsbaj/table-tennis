import { expect, test } from "vitest";

import { createGameState, SIMULATION_HZ, stepFreeFlight } from "./index";

test("a drop moves by half g t² from the very first tick", () => {
  const { ball } = createGameState("singles");
  ball.position.y = 2;
  for (let tick = 1; tick <= SIMULATION_HZ / 2; tick++) {
    stepFreeFlight(ball);
    const time = tick / SIMULATION_HZ;
    expect(ball.position.y).toBeCloseTo(2 - 4.905 * time ** 2, 12);
    expect(ball.velocity.y).toBeCloseTo(-9.81 * time, 12);
  }
  expect(ball.position.x).toBe(0);
  expect(ball.position.z).toBe(0.685);
});

test("an oblique shot reaches its apex and returns to launch height at equal speed", () => {
  const ball = {
    position: { x: 0.25, y: 1.02, z: 1.1 },
    velocity: { x: -1, y: 2.4525, z: -4 },
  };
  for (let tick = 0; tick < SIMULATION_HZ / 4; tick++)
    stepFreeFlight(ball);
  expect(ball.velocity.y).toBeCloseTo(0, 12);
  expect(ball.position.y).toBeCloseTo(1.3265625, 12);
  for (let tick = 0; tick < SIMULATION_HZ / 4; tick++)
    stepFreeFlight(ball);
  expect(ball.position.x).toBeCloseTo(-0.25, 12);
  expect(ball.position.y).toBeCloseTo(1.02, 12);
  expect(ball.position.z).toBeCloseTo(-0.9, 12);
  expect(ball.velocity.x).toBe(-1);
  expect(ball.velocity.y).toBeCloseTo(-2.4525, 12);
  expect(ball.velocity.z).toBe(-4);
});

test("resuming a saved falling ball requires no launch data or hidden clock", () => {
  const { ball } = createGameState("doubles");
  ball.velocity = { x: 0.6, y: -1, z: 3 };
  stepFreeFlight(ball);
  const saved = { position: { ...ball.position }, velocity: { ...ball.velocity } };
  for (let tick = 0; tick < SIMULATION_HZ; tick++) {
    stepFreeFlight(ball);
    stepFreeFlight(saved);
  }
  expect(saved).toEqual(ball);
  // No implicit floor or table in the free-flight step.
  expect(ball.position.y).toBeLessThan(0);
});
