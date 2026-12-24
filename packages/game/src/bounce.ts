import { firstCollision, flightAt, settle, type Collision, type Surface } from "./collision";
import { BALL, SIMULATION_HZ, TABLE, type Vector3 } from "./world";
import type { FlightModel } from "./flight";
import type { BallState } from "./state";

const TICK = 1 / SIMULATION_HZ;
const INERTIA_RATIO = 2 / 3; // I / (m r²) for a thin spherical shell

// Restitution and friction. Only the table is calibrated against a drop test.
const materials = {
  table: { restitution: 0.909, friction: 0.25 },
  edge: { restitution: 0.909, friction: 0.25 },
  side: { restitution: 0.65, friction: 0.25 },
  net: { restitution: 0.12, friction: 0.35 },
  cord: { restitution: 0.36, friction: 0.22 },
  post: { restitution: 0.6, friction: 0.25 },
};

export interface CourtContact extends Collision {
  /** Time is in seconds from the beginning of this tick. */
  outgoing: BallState;
}

function cross(a: Vector3, b: Vector3): Vector3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function rebound(ball: BallState, n: Vector3, kind: Surface): void {
  const { velocity: v, angularVelocity: spin } = ball;
  const { restitution, friction } = materials[kind];
  const vn = v.x * n.x + v.y * n.y + v.z * n.z;
  const normalChange = -(1 + restitution) * vn;
  // Tangential speed of the contact point, including rotation about the centre.
  const turn = cross(n, spin);
  const slip = {
    x: v.x - vn * n.x + BALL.radius * turn.x,
    y: v.y - vn * n.y + BALL.radius * turn.y,
    z: v.z - vn * n.z + BALL.radius * turn.z,
  };
  const speed = Math.hypot(slip.x, slip.y, slip.z);
  const sticking = INERTIA_RATIO / (1 + INERTIA_RATIO);
  const fraction = speed === 0 ? 0 : Math.min(friction * normalChange / speed, sticking);
  v.x += normalChange * n.x - fraction * slip.x;
  v.y += normalChange * n.y - fraction * slip.y;
  v.z += normalChange * n.z - fraction * slip.z;
  const torque = cross(n, slip);
  const scale = fraction / (BALL.radius * INERTIA_RATIO);
  spin.x += torque.x * scale;
  spin.y += torque.y * scale;
  spin.z += torque.z * scale;
}

function copyInto(ball: BallState, state: BallState): void {
  Object.assign(ball.position, state.position);
  Object.assign(ball.velocity, state.velocity);
  Object.assign(ball.angularVelocity, state.angularVelocity);
}

// Return contacts in time order, even when a net hit and a bounce share a tick.
export function stepCourtFlight(ball: BallState, model: FlightModel = "air"): CourtContact[] {
  const contacts: CourtContact[] = [];
  let elapsed = 0;
  while (elapsed < TICK) {
    const remaining = TICK - elapsed;
    const end = flightAt(ball, model, remaining);
    const hit = firstCollision(ball, end, remaining, model);
    // Collapse chatter from repeated contacts on the same support. Always
    // consume the rest of the tick, even when wedged between net and table.
    if (!hit || contacts.at(-1)?.kind === hit.kind || contacts.length >= 4) {
      settle(end);
      copyInto(ball, end);
      break;
    }
    const outgoing = flightAt(hit.incoming, model, 0);
    rebound(outgoing, hit.normal, hit.kind);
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
