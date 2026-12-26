import { bodyCollision, type BodyCollision, type BodySweep } from "./body-contact";
import { firstCollision, flightAt, settle, type Collision } from "./collision";
import {
  paddleCollision,
  type PaddleCollision,
  type PaddleSweep,
  type SeatSweep,
  type Team,
} from "./paddle-contact";
import { cloneBall, type BallState } from "./state";
import { cross, dot, subtract } from "./vector";
import { BALL, SIMULATION_HZ, TABLE, type Vector3 } from "./world";
import type { FlightModel } from "./flight";

const TICK = 1 / SIMULATION_HZ;
const INERTIA_RATIO = 2 / 3; // I / (m r²) for a thin spherical shell
const RUBBER_ELASTICITY = 0.22;

// Restitution and friction. Only the table is calibrated against a drop test.
const materials = {
  table: { restitution: 0.909, friction: 0.25 },
  edge: { restitution: 0.909, friction: 0.25 },
  side: { restitution: 0.65, friction: 0.25 },
  net: { restitution: 0.12, friction: 0.35 },
  cord: { restitution: 0.36, friction: 0.22 },
  post: { restitution: 0.6, friction: 0.25 },
  body: { restitution: 0.28, friction: 0.45 },
};

type Hit = Collision | PaddleCollision | BodyCollision;
export type Surface = Hit["kind"];
export type CourtContact = Hit
& {
  /** Time is in seconds from the beginning of this tick. */
  outgoing: BallState;
};

function smooth(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

// Keep the true time, point and normal. Only soften the impulse for a ball
// still substantially over the rubber and moving into that face.
function rubberLip(hit: PaddleCollision, axis: Vector3): { normal: Vector3; grip: number } {
  const n = hit.normal;
  const cosine = dot(n, axis);
  const sign = Math.sign(cosine);
  const overhang = Math.sqrt(Math.max(0, 1 - cosine * cosine));
  const relative = subtract(hit.incoming.velocity, hit.surfaceVelocity);
  const closing = -sign * dot(relative, axis) / Math.hypot(relative.x, relative.y, relative.z);
  // Fade from rubber to a true glancing blow over 9–19 mm of a 20 mm radius.
  const grip = smooth((0.95 - overhang) / 0.5) * smooth((closing - 0.25) / 0.5);
  const x = n.x + grip * (sign * axis.x - n.x);
  const y = n.y + grip * (sign * axis.y - n.y);
  const z = n.z + grip * (sign * axis.z - n.z);
  const length = Math.hypot(x, y, z);
  return { normal: { x: x / length, y: y / length, z: z / length }, grip };
}

function centreRestitution(speed: number): number {
  return 0.86 - 0.012 * Math.min(speed, 15);
}

function bladeMaterial(hit: PaddleCollision, speed: number, grip: number): typeof materials.table {
  const face = centreRestitution(speed) - 0.17 * hit.offset ** 2;
  return { restitution: 0.5 + grip * (face - 0.5), friction: 0.3 + grip * 0.5 };
}

// Invert the same impulse law for a planned centre contact on grippy rubber.
// The sweep still has to meet the live ball and satisfy the friction limit.
export function planCentreHit(ball: BallState, velocity: Vector3, topspin: number, sidespin = 0): {
    normal: Vector3;
    speed: Vector3;
  }
  | undefined {
  const change = subtract(velocity, ball.velocity);
  if (Math.abs(change.z) < 1)
    return;
  // change × normal gives the angular impulse. The component parallel to
  // change must vanish, so the two requested spin components fix the third.
  const scale = BALL.radius * INERTIA_RATIO;
  const x = (topspin - ball.angularVelocity.x) * scale;
  const y = (sidespin - ball.angularVelocity.y) * scale;
  const z = -(x * change.x + y * change.y) / change.z;
  const squared = dot(change, change);
  const across = cross({ x, y, z }, change);
  const along = Math.sqrt(squared - dot(across, across) / squared);
  if (!(along > 0))
    return;
  const normal = {
    x: (across.x + along * change.x) / squared,
    y: (across.y + along * change.y) / squared,
    z: (across.z + along * change.z) / squared,
  };
  let closing = along / 2;
  for (let i = 0; i < 4; i++)
    closing = along / (1 + centreRestitution(closing));
  const grip = INERTIA_RATIO / (1 + INERTIA_RATIO) * (1 + RUBBER_ELASTICITY);
  const turn = cross(normal, ball.angularVelocity);
  function component(axis: keyof Vector3): number {
    const tangent = change[axis] - along * normal[axis];
    return ball.velocity[axis] + closing * normal[axis] + BALL.radius * turn[axis] + tangent / grip;
  }
  return { normal, speed: { x: component("x"), y: component("y"), z: component("z") } };
}

// Mouse play has no separate upward wrist axis. Model its effect as
// tangential rubber speed at contact. Keep the actual incoming spin,
// lateral stroke and normal impact speed in the impulse calculation.
function brushReturn(hit: PaddleCollision, touch: number): void {
  const { incoming, normal: n, surfaceVelocity: hand } = hit;
  const heading = Math.sign(n.z);
  const spin = -heading * incoming.angularVelocity.x;
  const brush = Math.max(0, Math.min(5, (180 - spin) * BALL.radius));
  const result = cloneBall(incoming);
  applyImpulse(result, hit, n, 1);
  const z = Math.abs(incoming.position.z);
  const pace = Math.max(2, heading * result.velocity.z);
  // Leave the player control of depth with forward speed and side brushes.
  // Estimate airtime with drag and allow for the dip of a spinning ball.
  const depth = Math.max(0.18, 0.58 + 0.145 * (pace - 4.5) - 0.49 * touch);
  const time = (z + depth) * 1.17 / pace;
  const lift = (TABLE.height + BALL.radius - incoming.position.y) * 1.12 / time +
    (5.2 + 0.12 * pace) * time;
  const grip = INERTIA_RATIO / (1 + INERTIA_RATIO) * (1 + RUBBER_ELASTICITY);
  const base = result.velocity.y + grip * brush;
  const boost = Math.max(-2, Math.min(6.5, brush + 1.43 * (lift - base)));
  hand.y += boost * (1 - n.y * n.y);
  hand.x -= boost * n.y * n.x;
  hand.z -= boost * n.y * n.z;
}

function rebound(ball: BallState, hit: Hit): void {
  if (hit.kind === "paddle" && hit.rubberAxis) {
    const { normal, grip } = rubberLip(hit, hit.rubberAxis);
    applyImpulse(ball, hit, normal, grip);
    // At very oblique incidence or high spin, insist on separation from the
    // physical edge. Recompute the impulse on the true normal if necessary.
    if (dot(subtract(ball.velocity, hit.surfaceVelocity), hit.normal) >= 0)
      return;
    copyInto(ball, hit.incoming);
  }
  applyImpulse(ball, hit, hit.normal, hit.kind === "paddle" && !hit.rim ? 1 : 0);
}

function applyImpulse(ball: BallState, hit: Hit, n: Vector3, grip: number): void {
  const { velocity: v, angularVelocity: spin } = ball;
  const relative = "surfaceVelocity" in hit ? subtract(v, hit.surfaceVelocity) : v;
  const vn = dot(relative, n);
  const { restitution, friction } = hit.kind === "paddle"
    ? bladeMaterial(hit, -vn, grip)
    : materials[hit.kind];
  const normalChange = -(1 + restitution) * vn;
  // Tangential speed of the contact point, including rotation about the centre.
  const turn = cross(n, spin);
  const slip = {
    x: relative.x - vn * n.x + BALL.radius * turn.x,
    y: relative.y - vn * n.y + BALL.radius * turn.y,
    z: relative.z - vn * n.z + BALL.radius * turn.z,
  };
  const speed = Math.hypot(slip.x, slip.y, slip.z);
  const sticking = INERTIA_RATIO / (1 + INERTIA_RATIO);
  // Grippy rubber can reverse some slip. Sliding still limits the impulse.
  const elastic = 1 + RUBBER_ELASTICITY * grip;
  const fraction = speed === 0 ? 0 : Math.min(friction * normalChange / speed, sticking * elastic);
  v.x += normalChange * n.x - fraction * slip.x;
  v.y += normalChange * n.y - fraction * slip.y;
  v.z += normalChange * n.z - fraction * slip.z;
  const torque = cross(n, slip);
  const scale = fraction / (BALL.radius * INERTIA_RATIO);
  spin.x += torque.x * scale;
  spin.y += torque.y * scale;
  spin.z += torque.z * scale;
}

// A close receive can be less than 50 ms after the bounce. Forecast the
// first rebound on a copy so the arm can settle before the live contact.
export function receiveAt(ball: BallState, seconds: number): Vector3 {
  const end = flightAt(ball, "air", seconds);
  if (ball.velocity.y >= 0 || end.position.y >= TABLE.height + BALL.radius)
    return end.position;
  const hit = firstCollision(ball, end, seconds, "air");
  if (hit?.kind !== "table")
    return end.position;
  const outgoing = cloneBall(hit.incoming);
  rebound(outgoing, hit);
  return flightAt(outgoing, "air", seconds - hit.time).position;
}

function copyInto(ball: BallState, state: BallState): void {
  Object.assign(ball.position, state.position);
  Object.assign(ball.velocity, state.velocity);
  Object.assign(ball.angularVelocity, state.angularVelocity);
}

// The receive window advances at each surface contact, including a bounce
// and a return in the same tick. A swing through air never closes it.
export interface TeamReceive {
  team: Team;
  phase: "waiting" | "open" | "closed";
  paddles: readonly SeatSweep[];
}

function firstPaddle(
  ball: BallState,
  paddle: PaddleSweep | TeamReceive,
  model: FlightModel,
  elapsed: number,
  limit: number,
): PaddleCollision | undefined {
  if ("from" in paddle)
    return paddleCollision(ball, paddle, model, elapsed, limit);
  if (paddle.phase !== "open")
    return;
  let first: PaddleCollision & Pick<SeatSweep, "seat"> | undefined;
  // Always search the same interval. Cutting the second sweep short
  // would change the collision solver's sampling and tie behaviour.
  for (const sweep of paddle.paddles) {
    if (!sweep.seat.startsWith(paddle.team))
      continue;
    const hit = paddleCollision(ball, sweep, model, elapsed, limit);
    if (hit && sweep.brush !== undefined && !hit.rim && Math.abs(hit.normal.z) > 0.65)
      brushReturn(hit, sweep.brush);
    if (
      hit && (!first || hit.time < first.time || hit.time === first.time && sweep.seat < first.seat)
    )
      first = { ...hit, seat: sweep.seat };
  }
  return first;
}

function advanceReceive(receive: TeamReceive, hit: Hit): void {
  if (hit.kind === "paddle" || hit.kind === "body" || hit.kind === "side")
    receive.phase = "closed";
  if (hit.kind === "table" || hit.kind === "edge") {
    const ownHalf = receive.team === "home" ? hit.point.z > 0 : hit.point.z < 0;
    receive.phase = receive.phase === "waiting" && ownHalf ? "open" : "closed";
  }
}

function firstHit(
  ball: BallState,
  end: BallState,
  model: FlightModel,
  elapsed: number,
  paddle?: PaddleSweep | TeamReceive,
  body?: readonly BodySweep[],
): Hit | undefined {
  const remaining = TICK - elapsed;
  const court = firstCollision(ball, end, remaining, model);
  const surface = (paddle && firstPaddle(ball, paddle, model, elapsed, court?.time ?? remaining)) ??
    court;
  const player = body && bodyCollision(ball, body, model, elapsed, surface?.time ?? remaining);
  return player && (!surface || player.time < surface.time) ? player : surface;
}

// Return contacts in time order, even when a net hit and a bounce share a tick.
export function stepCourtFlight(
  ball: BallState,
  model: FlightModel = "air",
  paddle?: PaddleSweep | TeamReceive,
  body?: readonly BodySweep[],
): CourtContact[] {
  const contacts: CourtContact[] = [];
  let elapsed = 0;
  while (elapsed < TICK) {
    const remaining = TICK - elapsed;
    const end = flightAt(ball, model, remaining);
    const hit = firstHit(ball, end, model, elapsed, paddle, body);
    // Collapse chatter from repeated contacts on the same support. Always
    // consume the rest of the tick, even when wedged between net and table.
    if (!hit || contacts.at(-1)?.kind === hit.kind || contacts.length >= 4) {
      settle(end);
      copyInto(ball, end);
      break;
    }
    const outgoing = cloneBall(hit.incoming);
    rebound(outgoing, hit);
    if (paddle && "paddles" in paddle)
      advanceReceive(paddle, hit);
    if (hit.kind === "paddle" || hit.kind === "body") {
      paddle = undefined;
      body = undefined;
    }
    elapsed += hit.time;
    // Settle sub-tick hops rather than reporting an infinite series of tiny impacts.
    if (hit.kind === "table" && outgoing.velocity.y < 4.905 * (TICK - elapsed))
      outgoing.velocity.y = 0;
    contacts.push({ ...hit, time: elapsed, outgoing });
    copyInto(ball, outgoing);
  }
  return contacts;
}

export type Miss = "long" | "wide";

// Classify a missed landing only once the ball has cleared the whole deck vertically.
export function missedTable(position: Vector3): Miss | undefined {
  if (position.y >= TABLE.height - TABLE.thickness - BALL.radius)
    return;
  if (Math.abs(position.z) > TABLE.length / 2)
    return "long";
  if (Math.abs(position.x) > TABLE.width / 2)
    return "wide";
}
