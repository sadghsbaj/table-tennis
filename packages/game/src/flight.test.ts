import { expect, test } from "vitest";

import { BALL, createGameState, SIMULATION_HZ, stepFreeFlight, type BallState } from "./index";

test("a drop moves by half g t² from the very first tick", () => {
  const { ball } = createGameState("singles");
  ball.position.y = 2;
  for (let tick = 1; tick <= SIMULATION_HZ / 2; tick++) {
    stepFreeFlight(ball, "gravity");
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
    angularVelocity: { x: 0, y: 0, z: 0 },
  };
  for (let tick = 0; tick < SIMULATION_HZ / 4; tick++)
    stepFreeFlight(ball, "gravity");
  expect(ball.velocity.y).toBeCloseTo(0, 12);
  expect(ball.position.y).toBeCloseTo(1.3265625, 12);
  for (let tick = 0; tick < SIMULATION_HZ / 4; tick++)
    stepFreeFlight(ball, "gravity");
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
  ball.angularVelocity = { x: 20, y: -65, z: 5 };
  stepFreeFlight(ball);
  const saved = {
    position: { ...ball.position },
    velocity: { ...ball.velocity },
    angularVelocity: { ...ball.angularVelocity },
  };
  for (let tick = 0; tick < SIMULATION_HZ; tick++) {
    stepFreeFlight(ball);
    stepFreeFlight(saved);
  }
  expect(saved).toEqual(ball);
  // No implicit floor or table in the free-flight step.
  expect(ball.position.y).toBeLessThan(0);
});

test("a drop through still air matches the closed form for quadratic drag", () => {
  const { ball } = createGameState("singles");
  ball.position.y = 2;
  const drag = 3.8e-4 / BALL.mass;
  const terminal = Math.sqrt(9.81 / drag);
  for (let tick = 1; tick <= SIMULATION_HZ * 5; tick++) {
    stepFreeFlight(ball);
    const phase = tick * 9.81 / (SIMULATION_HZ * terminal);
    expect(ball.position.y).toBeCloseTo(2 - Math.log(Math.cosh(phase)) / drag, 7);
    expect(ball.velocity.y).toBeCloseTo(-terminal * Math.tanh(phase), 7);
  }
});

function shot(x: number, y: number, z = 0): BallState {
  const ball = {
    position: { x: 0, y: 1, z: 1.2 },
    velocity: { x: 0, y: 1, z: -6 },
    angularVelocity: { x, y, z },
  };
  for (let tick = 0; tick < SIMULATION_HZ / 4; tick++)
    stepFreeFlight(ball);
  return ball;
}

test("topspin dips, backspin lifts and sidespin mirrors across the shot plane", () => {
  const flat = shot(0, 0);
  expect(flat.velocity.z).toBeGreaterThan(-6);
  expect(shot(-200, 0).position.y).toBeLessThan(flat.position.y);
  expect(shot(200, 0).position.y).toBeGreaterThan(flat.position.y);
  const left = shot(0, 200);
  const right = shot(0, -200);
  expect(left.position.x).toBeLessThan(0);
  expect(left.position.x).toBe(-right.position.x);
  expect(left.position.y).toBe(right.position.y);
  expect(left.position.z).toBe(right.position.z);
});

test("spin about the direction of a vertical drop decays without deflecting the ball", () => {
  const { ball } = createGameState("singles");
  const { ball: flat } = createGameState("singles");
  ball.angularVelocity.y = 350;
  for (let tick = 0; tick < SIMULATION_HZ / 2; tick++) {
    stepFreeFlight(ball);
    stepFreeFlight(flat);
  }
  expect(ball.position).toEqual(flat.position);
  expect(ball.velocity).toEqual(flat.velocity);
  expect(ball.angularVelocity.y).toBeCloseTo(350 * Math.exp(-0.04), 10);
});

test("a fast mixed-spin shot tracks an independent 120 kHz midpoint solution", () => {
  const ball = {
    position: { x: 0.3, y: 1.1, z: 1.15 },
    velocity: { x: -4, y: 3, z: -17 },
    angularVelocity: { x: -250, y: 150, z: 80 },
  };
  for (let tick = 0; tick < SIMULATION_HZ / 4; tick++)
    stepFreeFlight(ball);
  expect(ball.position.x).toBeCloseTo(-0.5799008, 6);
  expect(ball.position.y).toBeCloseTo(1.24480551, 6);
  expect(ball.position.z).toBeCloseTo(-2.14559968, 6);
  expect(ball.velocity.z).toBeCloseTo(-10.35375884, 6);
});
