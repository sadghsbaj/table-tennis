import { expect, test } from "vitest";

import { createBot, readShot } from "./bot";
import { stepCourtFlight } from "./bounce";
import { partnerPose, planCounter, READY, type Counter } from "./partner";
import { SIMULATION_HZ } from "./world";
import type { Difficulty } from "./match";
import type { BallState } from "./state";

function returnsIn(ball: BallState, plan: Counter, age: number): boolean {
  const events: string[] = [];
  let from = READY;
  for (let tick = age + 1; tick < age + 145 && events.length < 3; tick++) {
    const to = partnerPose(plan, tick);
    const hits = stepCourtFlight(ball, "air", events.length === 1 ? { from, to } : undefined);
    for (const hit of hits)
      events.push(hit.kind === "table" && hit.point.z > 0 ? "in" : hit.kind);
    from = to;
  }

  return events.join() === "table,paddle,in";
}

// Replay the 12 m/s central drive from the mouse test, with enough time
// between attempts to compare a sustained attack with a rested block.
function series(level: Difficulty, spacing: number, lateral = 0): number {
  const bot = createBot(level);
  for (let i = 0; i < 8; i++) {
    const age = i * spacing;
    const ball = {
      position: { x: 0, y: 1.096, z: 1.45 },
      velocity: { x: i % 2 ? lateral : -lateral, y: 0.382, z: -12 },
      angularVelocity: { x: -103, y: 0, z: 0 },
    };
    const plan = planCounter(ball, READY, age, i, 1, bot);
    if (!plan)
      return i;
    if (!returnsIn(ball, plan, age))
      return i;
  }
  return 8;
}

test("deeper blocks and recovery time decide a repeated drive", () => {
  const fast = SIMULATION_HZ;
  const medium = series("Medium", fast);
  const hard = series("Hard", fast);
  expect(series("Easy", fast)).toBe(0);
  expect(medium).toBeGreaterThan(0);
  expect(hard).toBeGreaterThan(medium);
  expect(hard).toBeLessThan(8);
  expect(series("Hard", fast, 0.75)).toBeLessThan(hard);
  expect(series("Medium", fast * 2)).toBe(8);
  expect(series("Hard", fast * 2)).toBe(8);
});

test(
  "a sudden change of pace costs reaction time and open balls invite a stronger attack",
  () => {
    const hard = createBot("Hard");
    const medium = createBot("Medium");
    if (!hard || !medium)
      throw new Error("Missing difficulty");
    const ready = { x: 0, y: 1.04, z: -1.4 };
    const attack = readShot(hard, ready, 4, 0, 92, 1, 1);
    expect(attack.drive).toBeGreaterThan(readShot(medium, ready, 4, 0, 92, 1, 1).drive);
    const steady = readShot({ ...hard, speed: 12 }, ready, 12, 120, 40, 1, 2);
    const surprise = readShot(hard, ready, 12, 120, 40, 1, 2);
    expect(surprise.reaction).toBeGreaterThan(steady.reaction);
    expect(surprise.drive).toBeLessThan(attack.drive);
  },
);
