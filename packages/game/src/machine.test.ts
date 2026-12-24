import { expect, test } from "vitest";

import { createBallMachine, stepBallMachine } from "./machine";
import { cloneBall, type BallState } from "./state";
import { BALL, SIMULATION_HZ, TABLE } from "./world";
import type { CourtContact } from "./bounce";

test("the bounce carries through the front, neutral and deep contact zones", () => {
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
  expect(ball.angularVelocity).toEqual({ x: 160, y: 0, z: 0 });
  let arrival = 0;
  const depths: number[] = [];
  for (let tick = 0; tick < SIMULATION_HZ; tick++) {
    contacts.push(...stepBallMachine(machine));
    expect(ball.position.x).toBe(0);
    if (ball.position.z >= 1.15 && ball.position.z <= 2.02) {
      expect(ball.position.y).toBeGreaterThan(0.95);
      expect(ball.position.y).toBeLessThan(1.11);
      depths.push(ball.position.z);
    }
    if (!arrival && ball.position.z >= TABLE.length / 2) {
      arrival = machine.age / SIMULATION_HZ;
      expect(ball.position.y).toBeGreaterThan(1);
      expect(ball.position.y).toBeLessThan(1.15);
    }
  }
  expect(contacts).toHaveLength(1);
  expect(contacts[0]?.kind).toBe("table");
  expect(contacts[0]?.point.z).toBeCloseTo(0.82, 2);
  expect(arrival).toBeCloseTo(0.67, 2);
  expect(depths.at(0)).toBeLessThan(1.18);
  expect(depths.at(-1)).toBeGreaterThan(1.99);
  expect(ball.angularVelocity.x).toBeGreaterThan(0);
});

test("every feed repeats the full flight without carrying spin or timing drift", () => {
  const machine = createBallMachine();
  const cycle = 2.5 * SIMULATION_HZ;
  function run(): BallState[] {
    return Array.from(
      { length: cycle },
      () => {
        stepBallMachine(machine);
        return cloneBall(machine.ball);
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

test("the drill allows one strike per ball and arms the blade again on reload", () => {
  const machine = createBallMachine();
  const from = { position: { x: 0, y: 1.05, z: 1.54 }, yaw: 0, pitch: 0, roll: 0 };
  const still = { from, to: from };
  const chase = { from, to: { ...from, position: { ...from.position, z: 1.48 } } };
  for (const feed of [1, 2]) {
    const contacts: CourtContact[] = [];
    for (let tick = 0; tick < 2.5 * SIMULATION_HZ; tick++) {
      const sweep = machine.struck ? chase : still;
      contacts.push(...stepBallMachine(machine, sweep));
    }
    const strikes = contacts.filter((hit) => hit.kind === "paddle");
    expect(strikes).toHaveLength(1);
    expect(strikes.at(0)?.outgoing.velocity.z).toBeLessThan(0);
    expect(machine.struck).toBe(false);
    expect(machine.feed).toBe(feed + 1);
  }
});
