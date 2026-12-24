import { stepCourtFlight, type CourtContact } from "./bounce";
import { BALL, SIMULATION_HZ, TABLE } from "./world";
import type { BallState } from "./state";

// Hold the ball at the outlet, then leave time for it to clear the home end.
const READY_TICKS = 0.75 * SIMULATION_HZ;
const INTERVAL_TICKS = 2.25 * SIMULATION_HZ;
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
}

export function createBallMachine(): BallMachine {
  return {
    feed: 1,
    age: -READY_TICKS,
    ball: {
      position: { ...MACHINE_OUTLET },
      velocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    },
  };
}

export function stepBallMachine(machine: BallMachine): CourtContact[] {
  machine.age++;
  if (machine.age === INTERVAL_TICKS - READY_TICKS) {
    const next = createBallMachine();
    machine.feed++;
    machine.age = next.age;
    machine.ball = next.ball;
  }
  if (machine.age === 0)
    machine.ball.velocity = { x: 0, y: 2.1, z: 4.6 };
  if (machine.age <= 0 || machine.ball.position.y <= BALL.radius)
    return [];
  return stepCourtFlight(machine.ball);
}
