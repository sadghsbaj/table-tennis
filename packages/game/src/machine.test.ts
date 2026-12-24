import { expect, test } from "vitest";

import { createBallMachine, stepBallMachine } from "./machine";
import { BALL, SIMULATION_HZ, TABLE } from "./world";
import type { CourtContact } from "./bounce";
import type { BallState } from "./state";

test("one central bounce leaves time to play the ball near the home end", () => {
  const machine = createBallMachine();
  const contacts: CourtContact[] = [];
  const { ball } = machine;
  const outlet = { ...ball.position };
  expect(outlet.z).toBeLessThan(0);
  for (let tick = 0; tick < 0.75 * SIMULATION_HZ; tick++) {
    stepBallMachine(machine);
    expect(ball.position).toEqual(outlet);
  }
  expect(machine.age).toBe(0);
  expect(ball.angularVelocity).toEqual({ x: 0, y: 0, z: 0 });
  let arrival = 0;
  for (let tick = 0; tick < SIMULATION_HZ; tick++) {
    contacts.push(...stepBallMachine(machine));
    expect(ball.position.x).toBe(0);
    if (!arrival && ball.position.z >= TABLE.length / 2) {
      arrival = machine.age / SIMULATION_HZ;
      expect(ball.position.y).toBeGreaterThan(1);
      expect(ball.position.y).toBeLessThan(1.15);
    }
  }
  expect(contacts).toHaveLength(1);
  expect(contacts[0]?.kind).toBe("table");
  expect(contacts[0]?.point.z).toBeCloseTo(0.86, 2);
  expect(arrival).toBeGreaterThan(0.75);
  expect(arrival).toBeLessThan(0.85);
  expect(ball.angularVelocity.x).toBeGreaterThan(0);
});

test("every feed repeats the full flight without carrying spin or timing drift", () => {
  const machine = createBallMachine();
  const cycle = 2.25 * SIMULATION_HZ;
  function run(): BallState[] {
    return Array.from(
      { length: cycle },
      () => {
        stepBallMachine(machine);
        return structuredClone(machine.ball);
      },
    );
  }
  const reference = run();
  expect(reference.at(-2)?.position.y).toBeLessThanOrEqual(BALL.radius);
  expect(machine).toEqual({ ...createBallMachine(), feed: 2 });
  for (let feed = 3; feed <= 6; feed++) {
    expect(run()).toEqual(reference);
    expect(machine.feed).toBe(feed);
  }
});
