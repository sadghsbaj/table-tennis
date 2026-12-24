import { BALL, SIMULATION_HZ, type Vector3 } from "./world";
import type { BallState } from "./state";

export type FlightModel = "air" | "gravity";

const TICK_SECONDS = 1 / SIMULATION_HZ;
export const GRAVITY = 9.81; // m/s², towards negative Y
// Force coefficients divided by ball mass. See specs/plans/005-ball-flight.md.
const DRAG = 3.8e-4 / BALL.mass;
const MAGNUS = 4.86e-6 / BALL.mass;
const AIR_DENSITY = 1.2; // kg/m³
const MAX_LIFT = 0.43 * AIR_DENSITY * Math.PI * BALL.radius ** 2 / (2 * BALL.mass);
const SPIN_LOSS = 0.08; // per second

function gravityStep({ position, velocity }: BallState, seconds: number): void {
  const nextVelocityY = velocity.y - GRAVITY * seconds;
  position.x += velocity.x * seconds;
  // Under constant acceleration the mean of both velocities gives exact displacement.
  position.y += (velocity.y + nextVelocityY) * 0.5 * seconds;
  position.z += velocity.z * seconds;
  velocity.y = nextVelocityY;
}

function acceleration(v: Vector3, spin: Vector3, retention: number): Vector3 {
  const speedSquared = v.x * v.x + v.y * v.y + v.z * v.z;
  if (speedSquared === 0)
    return { x: 0, y: -GRAVITY, z: 0 };

  const drag = -DRAG * Math.sqrt(speedSquared);
  // ω × v keeps lift perpendicular to travel, even for mixed spin.
  const x = spin.y * v.z - spin.z * v.y;
  const y = spin.z * v.x - spin.x * v.z;
  const z = spin.x * v.y - spin.y * v.x;
  const strength = MAGNUS * retention;
  // Limit lift smoothly at high spin ratios and as the ball slows near its apex.
  const ratio = strength * Math.sqrt(x * x + y * y + z * z) / (MAX_LIFT * speedSquared);
  const lift = strength / Math.sqrt(1 + ratio * ratio);
  return {
    x: drag * v.x + lift * x,
    y: drag * v.y + lift * y - GRAVITY,
    z: drag * v.z + lift * z,
  };
}

function predict(v: Vector3, a: Vector3, seconds: number): Vector3 {
  return { x: v.x + a.x * seconds, y: v.y + a.y * seconds, z: v.z + a.z * seconds };
}

function integrate(
  out: Vector3,
  a: Vector3,
  b: Vector3,
  c: Vector3,
  d: Vector3,
  seconds: number,
): void {
  const weight = seconds / 6;
  out.x += weight * (a.x + 2 * b.x + 2 * c.x + d.x);
  out.y += weight * (a.y + 2 * b.y + 2 * c.y + d.y);
  out.z += weight * (a.z + 2 * b.z + 2 * c.z + d.z);
}

// Advance one uninterrupted tick. Contacts and the game clock belong to the caller.
export function stepFreeFlight(ball: BallState, model: FlightModel = "air"): void {
  advanceFlight(ball, model, TICK_SECONDS);
}

// Internal substep for the two parts of a tick split by a contact.
export function advanceFlight(ball: BallState, model: FlightModel, seconds: number): void {
  if (model === "gravity")
    return gravityStep(ball, seconds);

  // RK4 for position and velocity. Evaluate exponential spin decay at each stage.
  const { position, velocity, angularVelocity: spin } = ball;
  const half = Math.exp(-SPIN_LOSS * seconds / 2);
  const retention = half * half;
  const a1 = acceleration(velocity, spin, 1);
  const v2 = predict(velocity, a1, seconds / 2);
  const a2 = acceleration(v2, spin, half);
  const v3 = predict(velocity, a2, seconds / 2);
  const a3 = acceleration(v3, spin, half);
  const v4 = predict(velocity, a3, seconds);
  const a4 = acceleration(v4, spin, retention);
  integrate(position, velocity, v2, v3, v4, seconds);
  integrate(velocity, a1, a2, a3, a4, seconds);
  spin.x *= retention;
  spin.y *= retention;
  spin.z *= retention;
}
