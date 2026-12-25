import { stepCourtFlight, type CourtContact, type TeamReceive } from "./bounce";
import { BALL, SIMULATION_HZ, TABLE } from "./world";
import type { PaddleSweep } from "./paddle-contact";
import type { BallState } from "./state";

// Hold the ball at the outlet, then leave time for it to clear the home end.
const READY_TICKS = 0.75 * SIMULATION_HZ;
const INTERVAL_TICKS = 2.5 * SIMULATION_HZ;
export const FEED_VELOCITY = Object.freeze({ x: 0, y: 2.22, z: 4.7 });
export const FEED_TOPSPIN = 160;
export const MACHINE_OUTLET = Object.freeze({
  x: 0,
  y: TABLE.height + 0.28,
  z: -TABLE.length / 2 + 0.19,
});

export interface BallMachine {
  feed: number;
  /** Ticks relative to release. Negative while the machine is loading. */
  age: number;
  ball: BallState;
  struck: boolean;
}

export function createBallMachine(): BallMachine {
  return {
    feed: 1,
    age: -READY_TICKS,
    struck: false,
    ball: {
      position: { ...MACHINE_OUTLET },
      velocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    },
  };
}

export function stepBallMachine(
  machine: BallMachine,
  paddle?: PaddleSweep | TeamReceive,
  alternate = false,
  lateralSpeed?: number,
): CourtContact[] {
  machine.age++;
  if (machine.age === INTERVAL_TICKS - READY_TICKS) {
    const next = createBallMachine();
    machine.feed++;
    machine.age = next.age;
    machine.struck = false;
    machine.ball = next.ball;
  }
  if (machine.age === 0) {
    // Forward roll carries the bounce through the full practice depth.
    // Same sequence for both profiles. Give a central recovery ball
    // between the left and right feeds.
    const wide = alternate && machine.feed % 2 === 0;
    const x = lateralSpeed ?? (wide ? machine.feed % 4 === 2 ? -0.75 : 0.75 : 0);
    machine.ball.velocity = { ...FEED_VELOCITY, x };
    machine.ball.angularVelocity.x = FEED_TOPSPIN;
  }
  if (machine.age <= 0 || machine.ball.position.y <= BALL.radius)
    return [];
  const hits = stepCourtFlight(machine.ball, "air", machine.struck ? undefined : paddle);
  if (hits.some((hit) => hit.kind === "paddle"))
    machine.struck = true;
  return hits;
}
