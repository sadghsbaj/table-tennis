import { bisect, flightAt, type Collision } from "./collision";
import { cross, dot, subtract } from "./vector";
import { BALL, BLADE, SIMULATION_HZ, type Vector3 } from "./world";
import type { FlightModel } from "./flight";
import type { PaddlePose } from "./paddle";
import type { BallState } from "./state";

/** World poses at the boundaries of one full physics tick. */
export interface PaddleSweep {
  from: PaddlePose;
  to: PaddlePose;
}

export interface PaddleCollision extends Omit<Collision, "kind"> {
  kind: "paddle";
  surfaceVelocity: Vector3;
  /** Elliptical distance from the centre, 0 to 1. */
  offset: number;
  rim: boolean;
  /** Blade axis at a contact on the outer lip of the rubber. */
  rubberAxis?: Vector3;
}

const HALF_CORE = BLADE.thickness / 2;
const HALF_DEPTH = HALF_CORE + BLADE.rubberThickness;
const EXTENT = Math.hypot(BLADE.radius * BLADE.stretch, HALF_DEPTH);
const EPSILON = 1e-10;

interface Frame {
  x: Vector3;
  y: Vector3;
  z: Vector3;
  spin: Vector3;
}

interface Proximity {
  distance: number;
  offset: number;
  rim: boolean;
}

interface Sample extends Proximity {
  ball: BallState;
  gap: Vector3;
  velocity: Vector3;
  approach: number;
  rubberAxis?: Vector3;
}

// The columns of Rx(pitch) Ry(yaw) Rz(roll), matching the visible blade.
// Differentiate those rotations about their world axes, in the same order.
function frame({ from, to }: PaddleSweep, time: number): Frame {
  const pitchRate = (to.pitch - from.pitch) * SIMULATION_HZ;
  const yawRate = (to.yaw - from.yaw) * SIMULATION_HZ;
  const rollRate = (to.roll - from.roll) * SIMULATION_HZ;
  const pitch = from.pitch + time * pitchRate;
  const yaw = from.yaw + time * yawRate;
  const roll = from.roll + time * rollRate;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  return {
    x: { x: cy * cr, y: cp * sr + sp * sy * cr, z: sp * sr - cp * sy * cr },
    y: { x: -cy * sr, y: cp * cr - sp * sy * sr, z: sp * cr + cp * sy * sr },
    z: { x: sy, y: -sp * cy, z: cp * cy },
    spin: {
      x: pitchRate + sy * rollRate,
      y: cp * yawRate - sp * cy * rollRate,
      z: sp * yawRate + cp * cy * rollRate,
    },
  };
}

// Closest point on a solid elliptical cylinder. Outside the ellipse the
// displacement must follow its normal, which generally misses the centre.
function closest(p: Vector3, radius: number, depth: number): Vector3 & Proximity {
  const a = radius;
  const b = radius * BLADE.stretch;
  const offset = Math.hypot(p.x / a, p.y / b);
  let { x, y } = p;
  if (offset > 1) {
    const lambda = bisect(
      b * Math.hypot(x, y),
      (t) => (a * x / (a * a + t)) ** 2 + (b * y / (b * b + t)) ** 2 > 1,
    );
    x *= a * a / (a * a + lambda);
    y *= b * b / (b * b + lambda);
  }
  const z = Math.max(-depth, Math.min(depth, p.z));
  const distance = Math.hypot(p.x - x, p.y - y, p.z - z);
  return { x, y, z, distance, offset: Math.min(1, offset), rim: offset > 1 };
}

function sample(sweep: PaddleSweep, linear: Vector3, time: number, ball: BallState): Sample {
  const { x, y, z, spin } = frame(sweep, time);
  const start = sweep.from.position;
  const centre = {
    x: start.x + linear.x * time,
    y: start.y + linear.y * time,
    z: start.z + linear.z * time,
  };
  const delta = subtract(ball.position, centre);
  const local = { x: dot(delta, x), y: dot(delta, y), z: dot(delta, z) };
  const rubber = closest(local, BLADE.rubberRadius, HALF_DEPTH);
  const core = closest(local, BLADE.radius, HALF_CORE);
  const hit = core.distance < rubber.distance ? core : rubber;
  const arm = {
    x: hit.x * x.x + hit.y * y.x + hit.z * z.x,
    y: hit.x * x.y + hit.y * y.y + hit.z * z.y,
    z: hit.x * x.z + hit.y * y.z + hit.z * z.z,
  };
  const turn = cross(spin, arm);
  const velocity = { x: linear.x + turn.x, y: linear.y + turn.y, z: linear.z + turn.z };
  const gap = subtract(delta, arm);
  const approach = dot(gap, subtract(ball.velocity, velocity));
  return {
    ball,
    gap,
    velocity,
    approach,
    distance: hit.distance,
    offset: hit.offset,
    rim: hit.rim || hit === core,
    rubberAxis: hit === rubber && hit.rim ? z : undefined,
  };
}

function impact(time: number, contact: Sample): PaddleCollision | undefined {
  const { ball, gap, approach, distance, velocity, offset, rim } = contact;
  if (approach >= -1e-12 || distance < BALL.radius - EPSILON)
    return;
  const normal = { x: gap.x / distance, y: gap.y / distance, z: gap.z / distance };
  return {
    kind: "paddle",
    time,
    normal,
    point: subtract(ball.position, gap),
    incoming: ball,
    surfaceVelocity: velocity,
    offset,
    rim,
    rubberAxis: contact.rubberAxis,
  };
}

// Bracket the first entry. Even a shallow graze can enter and leave between
// samples, so also check the minimum wherever the distance starts increasing.
function sweepBlade(at: (t: number) => Sample, seconds: number, steps: number): PaddleCollision
  | undefined {
  let a = at(0);
  if (a.distance <= BALL.radius + EPSILON)
    return impact(0, a);
  let low = 0;
  for (let i = 1; i <= steps; i++) {
    const high = seconds * i / steps;
    const b = at(high);
    let limit = high;
    if (b.distance > BALL.radius && a.approach < 0 && b.approach >= 0)
      limit = bisect(high, (t) => at(t).approach < 0, low);
    if (b.distance <= BALL.radius || limit < high && at(limit).distance < BALL.radius - EPSILON) {
      const t = bisect(limit, (s) => at(s).distance > BALL.radius, low);
      return impact(t, at(t));
    }
    a = b;
    low = high;
  }
}

export function paddleCollision(
  ball: BallState,
  sweep: PaddleSweep,
  model: FlightModel,
  elapsed: number,
  seconds: number,
): PaddleCollision | undefined {
  const { from, to } = sweep;
  const shift = subtract(to.position, from.position);
  const linear = {
    x: shift.x * SIMULATION_HZ,
    y: shift.y * SIMULATION_HZ,
    z: shift.z * SIMULATION_HZ,
  };
  const delta = subtract(ball.position, from.position);
  // Drag cannot add speed and Magnus lift is perpendicular to velocity.
  const travel = (Math.sqrt(dot(ball.velocity, ball.velocity)) + 9.81 * seconds) * seconds;
  const translation = Math.sqrt(dot(shift, shift));
  const reach = BALL.radius + EXTENT + travel + translation;
  if (dot(delta, delta) > reach * reach)
    return;
  const rotation = Math.abs(to.pitch - from.pitch) +
    Math.abs(to.yaw - from.yaw) +
    Math.abs(to.roll - from.roll);
  const distance = travel + (translation + EXTENT * rotation) * seconds * SIMULATION_HZ;
  const steps = Math.max(1, Math.ceil(distance / (BALL.radius / 2)));
  const at = (t: number) => sample(sweep, linear, elapsed + t, flightAt(ball, model, t));
  return sweepBlade(at, seconds, steps);
}
