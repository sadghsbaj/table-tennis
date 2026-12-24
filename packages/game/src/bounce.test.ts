import { expect, test } from "vitest";

import { receiveAt } from "./bounce";
import {
  BALL,
  SIMULATION_HZ,
  stepCourtFlight,
  stepFreeFlight,
  TABLE,
  type BallState,
} from "./index";
import { cloneBall } from "./state";

const height = TABLE.height + BALL.radius;

function shot(vx = 0, vy = -2, vz = -3): BallState {
  return {
    position: { x: 0, y: height, z: -0.5 },
    velocity: { x: vx, y: vy, z: vz },
    angularVelocity: { x: 0, y: 0, z: 0 },
  };
}

test("a 30 cm drop in air rebounds to about 23 cm", () => {
  const ball = shot(0, 0, 0);
  ball.position.y += 0.3;
  let bounces = 0;
  let peak = 0;
  for (let i = 0; i < SIMULATION_HZ * 0.65; i++) {
    if (stepCourtFlight(ball).at(0))
      bounces++;
    expect(ball.position.y).toBeGreaterThanOrEqual(height);
    if (bounces)
      peak = Math.max(peak, ball.position.y - height);
  }
  expect(bounces).toBe(1);
  expect(peak).toBeCloseTo(0.23, 3);
  expect(ball.angularVelocity).toEqual({ x: 0, y: 0, z: 0 });
});

test("the predicted receive follows the first bounce without advancing the live ball", () => {
  const ball = shot(0.7, -2.4, -3.2);
  ball.position.y += 0.18;
  ball.angularVelocity.x = -150;
  const expected = receiveAt(ball, 15 / SIMULATION_HZ);
  expect(ball.position).toEqual({ x: 0, y: height + 0.18, z: -0.5 });
  expect(ball.velocity).toEqual({ x: 0.7, y: -2.4, z: -3.2 });
  expect(ball.angularVelocity.x).toBe(-150);
  for (let tick = 0; tick < 15; tick++)
    stepCourtFlight(ball);
  expect(expected.y).toBeGreaterThan(height + 0.1);
  for (const axis of ["x", "y", "z"] as const)
    expect(expected[axis]).toBeCloseTo(ball.position[axis], 4);
});

test("a fast impact splits the tick and advances the rest at the new velocity", () => {
  const ball = shot(1, -14, -3);
  const time = 0.003;
  const remaining = 1 / SIMULATION_HZ - time;
  ball.position.y += 14 * time + 4.905 * time ** 2;
  const hit = stepCourtFlight(ball, "gravity").at(0);
  if (!hit)
    throw new Error("Missing table contact");
  expect(hit.time).toBeCloseTo(time, 9);
  expect(hit.incoming.position.y).toBe(height);
  expect(hit.incoming.position.z).toBeCloseTo(-0.5 - time * 3, 9);
  expect(hit.incoming.velocity.y).toBeCloseTo(-14 - time * 9.81, 8);
  const launch = 0.909 * (14 + time * 9.81);
  expect(hit.outgoing.velocity.y).toBeCloseTo(launch, 8);
  expect(ball.position.y).toBeCloseTo(height + launch * remaining - 4.905 * remaining ** 2, 8);
  expect(ball.position.z).toBeCloseTo(-0.5 - time * 3 - remaining * 1.8, 8);
  expect(stepCourtFlight(ball, "gravity").at(0)).toBeUndefined();
  expect(hit.outgoing.position.y).toBe(height);
});

test("friction reaches rolling contact without reversing slip", () => {
  const ball = shot(0.6, -2, -0.8);
  ball.angularVelocity.y = 80;
  const hit = stepCourtFlight(ball, "gravity").at(0);
  expect(hit?.time).toBe(0);
  expect(ball.velocity.x).toBeCloseTo(0.36, 12);
  expect(ball.velocity.z).toBeCloseTo(-0.48, 12);
  expect(ball.velocity.x + BALL.radius * ball.angularVelocity.z).toBeCloseTo(0, 12);
  expect(ball.velocity.z - BALL.radius * ball.angularVelocity.x).toBeCloseTo(0, 12);
  expect(ball.angularVelocity.y).toBe(80);
});

test("a sliding contact shares one friction budget between both axes", () => {
  const ball = shot(3, -1, -4);
  stepCourtFlight(ball, "gravity").at(0);
  const limit = 0.25 * 1.909;
  expect(ball.velocity.x).toBeCloseTo(3 - 0.6 * limit, 12);
  expect(ball.velocity.z).toBeCloseTo(-4 + 0.8 * limit, 12);
  expect(ball.angularVelocity.x).toBeCloseTo(-0.8 * limit * 75, 12);
  expect(ball.angularVelocity.z).toBeCloseTo(-0.6 * limit * 75, 12);
});

function energy(ball: BallState): number {
  const v = ball.velocity;
  const w = ball.angularVelocity;
  const inertia = 2 / 3 * BALL.mass * BALL.radius ** 2;
  return (
    (BALL.mass * (v.x ** 2 + v.y ** 2 + v.z ** 2) + inertia * (w.x ** 2 + w.y ** 2 + w.z ** 2)) / 2
  );
}

test(
  "topspin can add pace, rolling preserves it and backspin brakes without creating energy",
  () => {
    function pace(spin: number): number {
      const ball = shot(0, -4, -3);
      ball.angularVelocity.x = spin;
      const before = energy(ball);
      const hit = stepCourtFlight(ball).at(0);
      if (!hit)
        throw new Error("Missing table contact");
      expect(energy(hit.outgoing)).toBeLessThan(before);
      return -hit.outgoing.velocity.z;
    }
    expect(pace(-300)).toBeGreaterThan(3);
    expect(pace(-150)).toBe(3);
    expect(pace(0)).toBeLessThan(3);
    expect(pace(300)).toBeLessThan(pace(0));
  },
);

test("only the top face at the instant of crossing can cause a bounce", () => {
  const edge = shot(10, -2, 0);
  edge.position.x = TABLE.width / 2 - 0.02;
  edge.position.y += 0.002;
  expect(stepCourtFlight(edge, "gravity").at(0)).toBeDefined();
  expect(edge.position.x).toBeGreaterThan(TABLE.width / 2);

  const wide = shot(10, -2, 0);
  wide.position.x = TABLE.width / 2 - 0.01;
  wide.position.y += 0.01;
  const long = shot();
  long.position.z = -TABLE.length / 2 - 0.03;
  const below = shot(0, 3);
  below.position.y -= 0.005;
  for (const ball of [wide, long, below, shot(0, 2)]) {
    const free = cloneBall(ball);
    stepFreeFlight(free);
    expect(stepCourtFlight(ball).at(0)).toBeUndefined();
    expect(ball).toEqual(free);
  }
});

test("small hops settle without sinking or emitting repeated contacts at rest", () => {
  const ball = shot(0, -0.01, 0);
  expect(stepCourtFlight(ball).at(0)).toBeDefined();
  for (let i = 0; i < SIMULATION_HZ; i++) {
    expect(stepCourtFlight(ball).at(0)).toBeUndefined();
    expect(ball.position.y).toBe(height);
    expect(ball.velocity.y).toBe(0);
  }
});
