import { receiveAt } from "./bounce";
import { lateralReach } from "./paddle";
import { BALL, BLADE, SIMULATION_HZ, TABLE } from "./world";
import type { PaddleSweep } from "./paddle-contact";
import type { BallState, PlayerState } from "./state";

type Offset = { x: number; y: number };

const MAX_REACH = 0.135;
const MAX_STEP = 1.55 / SIMULATION_HZ;
const CENTRE = 0.04;
export const REACH_LIMIT = 0.235;
const CONTACT_WINDOW = 0.032;
const STEP_DAMPING = 0.6;
const APPROACH = 0.16;
export const CONTACT_DEPTH = BALL.radius + BLADE.thickness / 2 + BLADE.rubberThickness;

// The elbow absorbs part of the last step. Keep mouse travel intact.
function throughContact(offset: Offset, lateral: number): Offset {
  const x = offset.x - lateral * STEP_DAMPING / SIMULATION_HZ;
  return Math.hypot(x, offset.y) > MAX_REACH ? offset : { x, y: offset.y };
}

// Estimate the crossing of the current blade depth. Stop tracking the
// ball during contact so the assist cannot turn a rebound into a swipe.
function correction(
  offset: Offset,
  { from, to: blade }: PaddleSweep,
  ball: BallState,
  feet?: PlayerState["velocity"],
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
  if (time < CONTACT_WINDOW) {
    if (Math.abs(position.x - blade.position.x) > REACH_LIMIT)
      return offset;
    return throughContact(offset, lateral);
  }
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
  const distance = Math.hypot(x, y);
  if (distance >= REACH_LIMIT)
    return { x: 0, y: 0 };
  // Only deliberate lateral mouse travel takes precedence over reaching.
  const speed = (blade.position.x - from.position.x + offset.x) * SIMULATION_HZ;
  const weight = 1 / (1 + Math.abs(speed - lateral) * 0.55);
  const amount = distance <= CENTRE
    ? 0
    : Math.min(distance - CENTRE, MAX_REACH, (REACH_LIMIT - distance) * 2) / distance;
  const lead = lateral * STEP_DAMPING * CONTACT_WINDOW;
  const target = { x: x * amount * weight + lead, y: y * amount };
  const ramp = Math.min(1, (APPROACH - time) / 0.035);
  const scale = ramp * MAX_REACH / Math.max(MAX_REACH, Math.hypot(target.x, target.y));
  return { x: target.x * scale, y: target.y * scale };
}

/** Adjust only the visible world pose. The mouse target stays in local space. */
export function stepReach(
  offset: Offset,
  sweep: PaddleSweep,
  ball?: BallState,
  feet?: PlayerState["velocity"],
  shoulder = 0,
): void {
  const target = ball ? correction(offset, sweep, ball, feet) : { x: 0, y: 0 };
  const dx = target.x - offset.x;
  const dy = target.y - offset.y;
  const distance = Math.hypot(dx, dy);
  const speed = ball ? MAX_STEP : 0.9 / SIMULATION_HZ;
  const response = ball || distance < 0.0001 ? 1 : 0.2;
  const scale = Math.min(response, speed / Math.max(speed, distance));
  offset.x += dx * scale;
  offset.y += dy * scale;
  // Use only the arm travel still available after the player's own reach.
  const x = sweep.to.position.x;
  offset.x = lateralReach(x + offset.x, shoulder) - lateralReach(x, shoulder);
  sweep.to.position.x += offset.x;
  sweep.to.position.y += offset.y;
}
