import { expect, test } from "vitest";

import { BALL, SIMULATION_HZ, stepCourtFlight, type BallState, type BodySweep } from "./index";
import { dot, subtract } from "./vector";

function drive(speed = 12): BallState {
  return {
    position: { x: 0, y: 1.1, z: -1.5 },
    velocity: { x: 0, y: 0, z: -speed },
    angularVelocity: { x: 0, y: 0, z: 0 },
  };
}

function arm(z = -1.6, speed = 0): BodySweep {
  const segment = (depth: number) => ({
    a: { x: -0.2, y: 1.1, z: depth },
    b: { x: 0.2, y: 1.1, z: depth },
  });
  return { part: "arm", radius: 0.045, from: segment(z), to: segment(z + speed / SIMULATION_HZ) };
}

test("a fast ball crosses the whole arm in one tick but bounces off its front", () => {
  const ball = drive(32);
  const hits = stepCourtFlight(ball, "gravity", undefined, [arm(-1.69), arm()]);
  expect(hits).toHaveLength(1);
  const hit = hits.at(0);
  expect(hit?.kind).toBe("body");
  expect(hit?.time).toBeCloseTo((0.1 - 0.045 - BALL.radius) / 32, 7);
  expect(hit?.point.z).toBeCloseTo(-1.555, 6);
  expect(ball.velocity.z).toBeCloseTo(32 * 0.28, 4);
  expect(ball.position.z).toBeGreaterThan(-1.5);
});

test("restitution uses the local speed of a swinging arm and friction transfers spin", () => {
  const ball = drive();
  ball.angularVelocity.y = 80;
  const sweep = arm(-1.6, 4);
  sweep.to.a.z = sweep.from.a.z;
  const hit = stepCourtFlight(ball, "gravity", undefined, [sweep]).at(0);
  if (hit?.kind !== "body")
    throw new Error("Missing arm contact");
  const { surfaceVelocity, normal, incoming } = hit;
  const centreX = hit.point.x - normal.x * sweep.radius;
  expect(surfaceVelocity.z).toBeCloseTo(4 * (centreX + 0.2) / 0.4, 8);
  const approach = dot(subtract(incoming.velocity, surfaceVelocity), normal);
  const separation = dot(subtract(hit.outgoing.velocity, surfaceVelocity), normal);
  expect(separation).toBeCloseTo(-0.28 * approach, 8);
  expect(ball.velocity.x).toBeGreaterThan(0);
  expect(ball.angularVelocity.y).toBeLessThan(80);
});

test(
  "a grazing drive glances off a rounded tip while a millimetre outside stays clear",
  () => {
    const ball = drive(25);
    ball.position.x = 0.2 + 0.045 + BALL.radius + 0.001;
    expect(stepCourtFlight(ball, "gravity", undefined, [arm()])).toEqual([]);
    const graze = drive(25);
    graze.position.x = ball.position.x - 0.002;
    expect(stepCourtFlight(graze, "gravity", undefined, [arm()])).toHaveLength(1);
    expect(graze.velocity.x).toBeGreaterThan(0);
    expect(graze.velocity.z).toBeLessThan(0);
    expect(stepCourtFlight(graze, "gravity", undefined, [arm()])).toEqual([]);
  },
);

test("the closer of a paddle and an arm intercepts the ball first", () => {
  const pose = { position: { x: 0, y: 1.1, z: -1.58 }, roll: 0, pitch: 0, yaw: 0 };
  const paddle = { from: pose, to: pose };
  const hit = (z: number) =>
    stepCourtFlight(drive(), "gravity", paddle, [arm(z)]).map((contact) => contact.kind);
  expect(hit(-1.64)).toEqual(["paddle"]);
  expect(hit(-1.59)).toEqual(["body"]);
});
