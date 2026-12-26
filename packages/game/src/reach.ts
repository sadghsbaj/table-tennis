import { receiveAt } from "./bounce";
import { lateralReach } from "./paddle";
import { BALL, BLADE, SIMULATION_HZ, TABLE } from "./world";
import type { PaddleSweep } from "./paddle-contact";
import type { BallState, PlayerState } from "./state";

type Offset = { x: number; y: number };
type Guard = { heightOnly: boolean; brake: number };

const MAX_REACH = 0.135;
const MAX_STEP = 1.55 / SIMULATION_HZ;
const GUARD_REACH = 0.175;
const GUARD_STEP = 1.7 / SIMULATION_HZ;
const CENTRE = 0.04;
export const REACH_LIMIT = 0.235;
const CONTACT_WINDOW = 0.032;
const STEP_DAMPING = 0.6;
const APPROACH = 0.16;
export const CONTACT_DEPTH = BALL.radius + BLADE.thickness / 2 + BLADE.rubberThickness;

function fraction(value: number): number {
  return Math.max(0, Math.min(1, value));
}

// The elbow absorbs part of the last step. On a running block, brake
// a fast sideways reach only once the ball is within the rubber's width.
function throughContact(
  offset: Offset,
  lateral: number,
  speed: number,
  error: number,
  guard?: Guard,
): Offset {
  if (Math.abs(error) > REACH_LIMIT || guard?.heightOnly)
    return offset;
  const sweep = speed - lateral;
  const across = (offset.x - error) * Math.sign(speed);
  const brake = (guard?.brake ?? 0) *
    fraction((across + 0.085) / 0.06) *
    fraction((Math.abs(sweep) - 0.2) / 1.5);
  const x = offset.x - (lateral * STEP_DAMPING + 0.5 * sweep * brake) / SIMULATION_HZ;
  return Math.hypot(x, offset.y) > (guard ? GUARD_REACH : MAX_REACH) ? offset : { x, y: offset.y };
}

// A mouse controls two axes. Set the height while the player is still
// moving into line. Only the last few centimetres of a near miss get
// lateral help, and only after the receiving bounce on a serve.
function guardTarget(
  x: number,
  y: number,
  sweep: number,
  lateral: number,
  heightOnly: boolean,
): Offset {
  const side = Math.abs(x);
  const lower = fraction((0.5 - side) / 0.18);
  const height = Math.sign(y) * Math.min(0.17, Math.max(0, Math.abs(y) - 0.028)) * lower;
  if (heightOnly)
    return { x: 0, y: height };
  const margin = Math.max(0, REACH_LIMIT - side);
  const travel = Math.min(Math.max(0, side - CENTRE), 0.11, margin * 1.5);
  const lead = lateral * STEP_DAMPING * CONTACT_WINDOW * fraction(margin / 0.065);
  const reach = Math.sign(x) * travel / (1 + Math.abs(sweep) * 0.32);
  return { x: reach + lead, y: height };
}

function practiceTarget(x: number, y: number, sweep: number, lateral: number): Offset {
  const distance = Math.hypot(x, y);
  if (distance >= REACH_LIMIT)
    return { x: 0, y: 0 };
  const weight = 1 / (1 + Math.abs(sweep) * 0.55);
  const amount = distance <= CENTRE
    ? 0
    : Math.min(distance - CENTRE, MAX_REACH, (REACH_LIMIT - distance) * 2) / distance;
  const lead = lateral * STEP_DAMPING * CONTACT_WINDOW;
  return { x: x * amount * weight + lead, y: y * amount };
}

// Estimate the crossing of the current blade depth. Stop tracking the
// ball during contact so the assist cannot turn a rebound into a swipe.
function correction(
  offset: Offset,
  { from, to: blade }: PaddleSweep,
  ball: BallState,
  feet?: PlayerState["velocity"],
  guard?: Guard,
): Offset {
  const { position, velocity } = ball;
  const side = Math.sign(blade.position.z);
  const gap = side * (blade.position.z - position.z);
  if (side * velocity.z <= 0 || gap < -CONTACT_DEPTH)
    return { x: 0, y: 0 };
  const closing = side * (velocity.z - (feet?.z ?? 0));
  const time = closing > 0 ? (gap - CONTACT_DEPTH) / closing : Infinity;
  if (time > APPROACH)
    return { x: 0, y: 0 };
  const lateral = feet?.x ?? 0;
  const speed = (blade.position.x - from.position.x + offset.x) * SIMULATION_HZ;
  if (time < CONTACT_WINDOW)
    return throughContact(offset, lateral, speed, position.x - blade.position.x, guard);
  const crossing = receiveAt(ball, time);
  // The new blade already contains this tick's step. Lead the remaining
  // foot travel so the arm can reach back if the player runs past the ball.
  const x = crossing.x - blade.position.x - lateral * (time - 1 / SIMULATION_HZ);
  // Leave room for the grip when reaching towards the bounce. Let the
  // wrist drop again past the end line to receive a falling ball.
  const beyond = Math.max(0, Math.abs(blade.position.z) - TABLE.length / 2);
  const height = Math.max(TABLE.height + 0.16 - beyond, crossing.y);
  // Ignore a projection that missed the deck.
  const y = crossing.y < TABLE.height && velocity.y < 0 ? 0 : height - blade.position.y;
  const target = guard
    ? guardTarget(x, y, speed - lateral, lateral, guard.heightOnly)
    : practiceTarget(x, y, speed - lateral, lateral);
  const ramp = Math.min(1, (APPROACH - time) / 0.035);
  const limit = guard ? GUARD_REACH : MAX_REACH;
  const scale = ramp * limit / Math.max(limit, Math.hypot(target.x, target.y));
  return { x: target.x * scale, y: target.y * scale };
}

/** Adjust only the visible world pose. The mouse target stays in local space. */
export function stepReach(
  offset: Offset,
  sweep: PaddleSweep,
  ball?: BallState,
  feet?: PlayerState["velocity"],
  shoulder = 0,
  guard?: Guard,
): void {
  const target = ball ? correction(offset, sweep, ball, feet, guard) : { x: 0, y: 0 };
  const dx = target.x - offset.x;
  const dy = target.y - offset.y;
  const distance = Math.hypot(dx, dy);
  const speed = ball ? guard ? GUARD_STEP : MAX_STEP : 0.9 / SIMULATION_HZ;
  const response = ball || distance < 0.0001 ? 1 : 0.2;
  const scale = Math.min(response, speed / Math.max(speed, distance));
  offset.x += dx * scale;
  offset.y += dy * scale;
  // Use only the arm travel still available after the player's own reach.
  const x = sweep.to.position.x;
  if (guard)
    offset.x = Math.min(MAX_REACH, Math.max(-MAX_REACH, offset.x));
  offset.x = lateralReach(x + offset.x, shoulder) - lateralReach(x, shoulder);
  sweep.to.position.x += offset.x;
  sweep.to.position.y += offset.y;
}
