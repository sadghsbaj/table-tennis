import { advanceFlight, stepFreeFlight, type FlightModel } from "./flight";
import { BALL, SIMULATION_HZ, TABLE, type Vector3 } from "./world";
import type { BallState } from "./state";

const HEIGHT = TABLE.height + BALL.radius;
const TICK = 1 / SIMULATION_HZ;
// See specs/plans/005-ball-flight.md for the drop calibration and friction estimate.
const RESTITUTION = 0.909;
const FRICTION = 0.25;
const INERTIA_RATIO = 2 / 3; // I / (m r²) for a thin spherical shell

export interface TableBounce {
  /** Seconds from the start of this tick. */
  time: number;
  incoming: BallState;
  outgoing: BallState;
}

function snapshot({ position, velocity, angularVelocity }: BallState): BallState {
  return {
    position: { ...position },
    velocity: { ...velocity },
    angularVelocity: { ...angularVelocity },
  };
}

function overTable({ x, z }: Vector3): boolean {
  return Math.abs(x) <= TABLE.width / 2 && Math.abs(z) <= TABLE.length / 2;
}

function rebound(ball: BallState): void {
  const { velocity: v, angularVelocity: spin } = ball;
  const normalChange = -(1 + RESTITUTION) * v.y;
  v.y *= -RESTITUTION;

  // Slip at the bottom of the ball is v + ω × (0, -r, 0), projected onto the table.
  const slipX = v.x + BALL.radius * spin.z;
  const slipZ = v.z - BALL.radius * spin.x;
  const slip = Math.hypot(slipX, slipZ);
  if (slip === 0)
    return;

  // Limit Coulomb friction to the impulse that brings the contact point to rest.
  const fraction = Math.min(FRICTION * normalChange / slip, INERTIA_RATIO / (1 + INERTIA_RATIO));
  const dx = -fraction * slipX;
  const dz = -fraction * slipZ;
  v.x += dx;
  v.z += dz;
  spin.x -= dz / (BALL.radius * INERTIA_RATIO);
  spin.z += dx / (BALL.radius * INERTIA_RATIO);
}

function crossingTime(start: BallState, model: FlightModel): number {
  if (start.position.y === HEIGHT && start.velocity.y < 0)
    return 0;
  // Only a crossing tick needs refinement. Bisect the same flight model used for play.
  let low = 0;
  let high = TICK;
  for (let i = 0; i < 28; i++) {
    const time = (low + high) / 2;
    const probe = snapshot(start);
    advanceFlight(probe, model, time);
    if (probe.position.y > HEIGHT)
      low = time;
    else
      high = time;
  }
  return high;
}

// Advance one tick against the top face only. Preserve the time left after impact.
export function stepTableFlight(ball: BallState, model: FlightModel = "air"): TableBounce
  | undefined {
  const start = snapshot(ball);
  stepFreeFlight(ball, model);
  if (start.position.y < HEIGHT || ball.position.y > HEIGHT || ball.velocity.y >= 0)
    return;
  if (start.position.y === HEIGHT && start.velocity.y === 0 && overTable(start.position)) {
    if (overTable(ball.position)) {
      ball.position.y = HEIGHT;
      ball.velocity.y = 0;
    }
    return;
  }

  const time = crossingTime(start, model);
  advanceFlight(start, model, time);
  if (!overTable(start.position))
    return;
  start.position.y = HEIGHT;
  const outgoing = snapshot(start);
  rebound(outgoing);
  Object.assign(ball.position, outgoing.position);
  Object.assign(ball.velocity, outgoing.velocity);
  Object.assign(ball.angularVelocity, outgoing.angularVelocity);
  advanceFlight(ball, model, TICK - time);
  // Once a whole hop fits into the remainder, settle the vertical motion.
  if (ball.position.y < HEIGHT && overTable(ball.position)) {
    ball.position.y = HEIGHT;
    ball.velocity.y = 0;
  }
  return { time, incoming: start, outgoing };
}
