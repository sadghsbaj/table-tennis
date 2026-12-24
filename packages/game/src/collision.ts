import { advanceFlight, type FlightModel } from "./flight";
import { cloneBall, type BallState } from "./state";
import { BALL, TABLE, type Vector3 } from "./world";

type Surface = "table" | "edge" | "side" | "net" | "cord" | "post";

interface Shape {
  kind: "table" | "post" | "net";
  min: Vector3;
  max: Vector3;
  radius: number;
}

const X = TABLE.width / 2;
const Z = TABLE.length / 2;
const Y = TABLE.height;
const TOP = Y + TABLE.netHeight;
const POST_X = X + TABLE.netOverhang - TABLE.postRadius;

function post(x: number): Shape {
  return {
    kind: "post",
    min: { x, y: Y, z: 0 },
    max: { x, y: TOP, z: 0 },
    radius: TABLE.postRadius,
  };
}

// A box, a finite sheet and two cylinders. Sweep the entire ball against each.
const shapes: Shape[] = [
  {
    kind: "table",
    min: { x: -X, y: Y - TABLE.thickness, z: -Z },
    max: { x: X, y: Y, z: Z },
    radius: 0,
  },
  post(-POST_X),
  post(POST_X),
  {
    kind: "net",
    min: { x: -POST_X, y: Y, z: 0 },
    max: { x: POST_X, y: TOP, z: 0 },
    radius: 0,
  },
];

export interface Collision {
  kind: Surface;
  time: number;
  normal: Vector3;
  point: Vector3;
  incoming: BallState;
}

export function flightAt(start: BallState, model: FlightModel, time: number): BallState {
  const state = cloneBall(start);
  if (time > 0) {
    advanceFlight(state, model, time);
    // Keep an existing support during the search for another contact. A ball
    // rolling on the cord, for example, can reach a post within this substep.
    settle(state, start);
  }
  return state;
}

function nearby(shape: Shape, a: Vector3, b: Vector3): boolean {
  // Include a small margin for curvature inside a 120 Hz tick.
  const pad = BALL.radius + shape.radius + 0.002;
  const { min, max } = shape;
  return (
    Math.min(a.y, b.y) <= max.y + pad &&
    Math.max(a.y, b.y) >= min.y - pad &&
    Math.min(a.z, b.z) <= max.z + pad &&
    Math.max(a.z, b.z) >= min.z - pad &&
    Math.min(a.x, b.x) <= max.x + pad &&
    Math.max(a.x, b.x) >= min.x - pad
  );
}

// Offset from the nearest point on the shape, including the flat caps of the posts.
function separation(shape: Shape, ball: BallState): Vector3
& { distance: number; approach: number } {
  const { min, max } = shape;
  const { position: p, velocity: v } = ball;
  let x = p.x - Math.max(min.x, Math.min(max.x, p.x));
  const y = p.y - Math.max(min.y, Math.min(max.y, p.y));
  let z = p.z - Math.max(min.z, Math.min(max.z, p.z));
  if (shape.kind === "post") {
    const radial = Math.hypot(x, z);
    const fraction = radial > shape.radius ? 1 - shape.radius / radial : 0;
    x *= fraction;
    z *= fraction;
  }
  const distance = Math.sqrt(x * x + y * y + z * z);
  const approach = x * v.x + y * v.y + z * v.z;
  return { x, y, z, distance, approach };
}

function surface(shape: Shape, normal: Vector3): Surface {
  if (shape.kind === "net")
    return normal.y > 0 ? "cord" : "net";
  if (shape.kind === "post")
    return "post";
  if (normal.y <= 0)
    return "side";
  return normal.x === 0 && normal.z === 0 ? "table" : "edge";
}

function locate(shape: Shape, incoming: BallState, time: number): Collision | undefined {
  const { x, y, z, distance, approach } = separation(shape, incoming);
  if (distance === 0 || approach >= -1e-12)
    return;
  const normal = { x: x / distance, y: y / distance, z: z / distance };
  const p = incoming.position;
  const point = { x: p.x - x, y: p.y - y, z: p.z - z };
  // Project onto the contact boundary to remove root-finding error.
  p.x = point.x + BALL.radius * normal.x;
  p.y = point.y + BALL.radius * normal.y;
  p.z = point.z + BALL.radius * normal.z;
  return { kind: surface(shape, normal), time, normal, point, incoming };
}

export function bisect(high: number, before: (time: number) => boolean, low = 0): number {
  for (let i = 0; i < 30; i++) {
    const time = (low + high) / 2;
    if (before(time))
      low = time;
    else
      high = time;
  }
  return high;
}

// Bracket the first entry. Even a shallow graze can enter and leave between
// samples, so also check the minimum wherever the distance starts increasing.
export function firstEntry(
  at: (time: number) => { distance: number; approach: number },
  seconds: number,
  steps: number,
): number | undefined {
  let a = at(0);
  if (a.distance <= BALL.radius + 1e-10)
    return 0;
  let low = 0;
  for (let i = 1; i <= steps; i++) {
    const high = seconds * i / steps;
    const b = at(high);
    let limit = high;
    if (b.distance > BALL.radius && a.approach < 0 && b.approach >= 0)
      limit = bisect(high, (t) => at(t).approach < 0, low);
    if (b.distance <= BALL.radius || limit < high && at(limit).distance < BALL.radius - 1e-10) {
      const t = bisect(limit, (s) => at(s).distance > BALL.radius, low);
      return t;
    }
    a = b;
    low = high;
  }
}

function sweep(
  shape: Shape,
  start: BallState,
  end: BallState,
  seconds: number,
  model: FlightModel,
): Collision | undefined {
  const radius = BALL.radius;
  const a = separation(shape, start);
  const b = separation(shape, end);
  // A tangent start may stay supported as gravity acts. Resolve this as a
  // constraint at the end of the substep, without generating a new impact.
  if (a.distance <= radius + 1e-12 && Math.abs(a.approach) < 1e-12)
    return;
  if (a.distance <= radius + 1e-12 && a.approach < -1e-12)
    return locate(shape, cloneBall(start), 0);
  // A ball already below the top face cannot bounce up through the deck.
  if (a.distance < radius - 1e-9)
    return;

  const at = (time: number) => separation(shape, flightAt(start, model, time));
  let high = seconds;
  if (b.distance > radius + 1e-12) {
    // Both endpoints can be clear even when a fast ball clips a corner or the cord.
    if (a.approach >= 0 || b.approach <= 0)
      return;
    high = bisect(seconds, (time) => at(time).approach < 0);
    if (at(high).distance >= radius)
      return;
  }
  const time = bisect(high, (t) => at(t).distance > radius);
  return locate(shape, flightAt(start, model, time), time);
}

export function firstCollision(
  start: BallState,
  end: BallState,
  seconds: number,
  model: FlightModel,
): Collision | undefined {
  let first: Collision | undefined;
  for (const shape of shapes) {
    if (!nearby(shape, start.position, end.position))
      continue;
    const hit = sweep(shape, start, end, seconds, model);
    if (hit && (!first || hit.time < first.time))
      first = hit;
  }
  return first;
}

// A ball can briefly roll on the cord after several tiny hops. Project the
// remaining substep out of the support and cancel only inward normal motion.
export function settle(ball: BallState, start?: BallState): void {
  for (const shape of shapes) {
    if (!nearby(shape, ball.position, ball.position))
      continue;
    const { x, y, z, distance, approach } = separation(shape, ball);
    const radius = BALL.radius;
    if (distance >= radius || distance === 0)
      continue;
    if (start) {
      const before = separation(shape, start);
      if (Math.abs(before.distance - radius) > 1e-12 || Math.abs(before.approach) > 1e-12)
        continue;
    }
    const offset = (radius - distance) / distance;
    ball.position.x += x * offset;
    ball.position.y += y * offset;
    ball.position.z += z * offset;
    const correction = Math.min(0, approach) / (distance * distance);
    ball.velocity.x -= x * correction;
    ball.velocity.y -= y * correction;
    ball.velocity.z -= z * correction;
  }
}
