import { SIMULATION_HZ } from "./world";
import type { BallState } from "./state";

const TICK_SECONDS = 1 / SIMULATION_HZ;
const GRAVITY = 9.81; // m/s², towards negative Y

// Advance one uninterrupted tick. Contacts and the game clock belong to the caller.
export function stepFreeFlight({ position, velocity }: BallState): void {
  const nextVelocityY = velocity.y - GRAVITY * TICK_SECONDS;
  position.x += velocity.x * TICK_SECONDS;
  // Under constant acceleration the mean of both velocities gives exact displacement.
  position.y += (velocity.y + nextVelocityY) * 0.5 * TICK_SECONDS;
  position.z += velocity.z * TICK_SECONDS;
  velocity.y = nextVelocityY;
}
