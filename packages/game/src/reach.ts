import { flightAt } from "./collision";
import { BALL, BLADE, SIMULATION_HZ } from "./world";
import type { PaddleSweep } from "./paddle-contact";
import type { BallState } from "./state";

type Offset = { x: number; y: number };

const MAX_REACH = 0.03;
const MAX_STEP = 0.46 / SIMULATION_HZ;
export const CONTACT_DEPTH = BALL.radius + BLADE.thickness / 2 + BLADE.rubberThickness;

// Estimate the crossing of the current blade depth. Ignore anything outside
// the last part of the approach. Hold the offset through contact so the
// correction itself cannot deliver a flick or change the player's timing.
function correction(offset: Offset, { from, to: blade }: PaddleSweep, ball: BallState): Offset {
  const { position, velocity } = ball;
  const side = Math.sign(blade.position.z);
  const gap = side * (blade.position.z - position.z);
  if (side * velocity.z <= 0 || gap < -CONTACT_DEPTH)
    return { x: 0, y: 0 };
  const time = (gap - CONTACT_DEPTH) / (side * velocity.z);
  if (time > 0.13)
    return { x: 0, y: 0 };
  if (time < 0.04)
    return offset;
  const crossing = flightAt(ball, "air", time).position;
  const x = crossing.x - blade.position.x;
  const y = crossing.y - blade.position.y;
  const distance = Math.hypot(x, y);
  // Leave the central 55 mm alone. Fade out again for clear misses.
  if (distance <= 0.055 || distance >= 0.13)
    return { x: 0, y: 0 };
  // Give an intentional sweep or step priority. Subtract the last assist
  // from the previous world pose before measuring sideways hand travel.
  const speed = Math.abs(blade.position.x - (from.position.x - offset.x)) * SIMULATION_HZ;
  const weight = Math.max(0, Math.min(1, (0.50 - speed) / 0.38));
  const amount = weight * Math.min(distance - 0.055, MAX_REACH, (0.13 - distance) * 2);
  return { x: x * amount / distance, y: y * amount / distance };
}

/** Adjust only the visible world pose. The mouse target stays in local space. */
export function stepReach(offset: Offset, sweep: PaddleSweep, ball?: BallState): void {
  const target = ball ? correction(offset, sweep, ball) : { x: 0, y: 0 };
  const dx = target.x - offset.x;
  const dy = target.y - offset.y;
  const scale = MAX_STEP / Math.max(MAX_STEP, Math.hypot(dx, dy));
  offset.x += dx * scale;
  offset.y += dy * scale;
  sweep.to.position.x += offset.x;
  sweep.to.position.y += offset.y;
}
