import { expect, test } from "vitest";

import { createBot, readShot } from "./bot";
import { stepCourtFlight, type CourtContact } from "./bounce";
import { counterFor, intercept, partnerPose, planCounter, READY, type Counter } from "./partner";
import { SIMULATION_HZ, TABLE } from "./world";
import type { Difficulty } from "./match";
import type { BallState } from "./state";

type Result = "in" | "miss" | "net" | "short" | "long" | "wide";

function replayContacts(ball: BallState, plan: Counter, age: number, origin = 0): CourtContact[] {
  const hits: CourtContact[] = [];
  let from = { ...READY, position: { ...READY.position, x: READY.position.x + origin } };
  for (let tick = age + 1; tick < age + 180; tick++) {
    const to = partnerPose(plan, tick);
    to.position.x += origin;
    const sweep = hits.length === 1 ? { from, to } : undefined;
    hits.push(...stepCourtFlight(ball, "air", sweep));
    if (ball.position.y < 0.7 || hits.length >= 5)
      break;
    from = to;
  }
  return hits;
}

function replay(ball: BallState, plan: Counter, age: number): Result {
  const hits = replayContacts(ball, plan, age);
  if (hits.at(1)?.kind !== "paddle")
    return "miss";
  const returnPath = hits.slice(2);
  const landing = returnPath.find((hit) => hit.kind === "table" || hit.kind === "edge");
  if (landing && landing.point.z > 0)
    return "in";
  if (returnPath.some((hit) => hit.kind === "net" || hit.kind === "cord"))
    return "net";
  if (landing)
    return "short";
  return Math.abs(ball.position.x) > TABLE.width / 2 ? "wide" : "long";
}

// Replay the 12 m/s central drive from the mouse test, with enough time
// between attempts to compare a sustained attack with a rested block.
function attempts(level: Difficulty, spacing: number, lateral = 0, run = 1): Result[] {
  const results: Result[] = [];
  const bot = createBot(level);
  for (let i = 0; i < 8; i++) {
    const age = i * spacing;
    const ball = {
      position: { x: 0, y: 1.096, z: 1.45 },
      velocity: { x: i % 2 ? lateral : -lateral, y: 0.382, z: -12 },
      angularVelocity: { x: -103, y: 0, z: 0 },
    };
    const plan = planCounter(ball, READY, age, i, run, bot);
    const result = plan ? replay(ball, plan, age) : "miss";
    results.push(result);
    if (result !== "in")
      break;
  }
  return results;
}

function series(level: Difficulty, spacing: number, lateral = 0): number {
  return attempts(level, spacing, lateral).filter((result) => result === "in").length;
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

test("under pressure a hard block can land, drop into the net, run long or miss", () => {
  const results = new Set<Result>();
  for (let run = 1; run <= 40; run++) {
    const lateral = [0, 0.65, 1.3, 1.8][run % 4];
    for (const result of attempts("Hard", 110, lateral, run))
      results.add(result);
  }
  for (const result of ["in", "net", "miss", "long"] as const)
    expect(results.has(result)).toBe(true);
});

test(
  "a rested bot keeps the original strike and Hard recovers more time under pressure",
  () => {
    const hard = createBot("Hard");
    const medium = createBot("Medium");
    if (!hard || !medium)
      throw new Error("Missing difficulty");
    const position = { x: 0.45, y: 1.04, z: -1.4 };
    const ready = readShot({ ...hard }, position, 8, 120, 88, 2, 2);
    expect(ready).toMatchObject({ punch: 0, delay: 0, drift: 0 });
    const a = readShot({ ...hard, load: 2, x: -0.5 }, position, 12, 120, 36, 2, 2);
    const b = readShot({ ...medium, load: 2, x: -0.5 }, position, 12, 120, 36, 2, 2);
    expect(a.punch).toBeGreaterThan(0);
    expect(a.punch).toBeLessThan(b.punch);
    expect(a.delay).toBeLessThan(b.delay);
    expect(a.drift).toBeLessThan(b.drift);
  },
);

// Both feeds invite a drive above the 8 m/s paddle limit. Replay the
// actual sweep so a plan alone cannot pass as a successful defence.
function defend(ball: BallState, origin: number): number {
  const bot = createBot("Hard");
  const target = intercept(ball, bot?.floor ?? 0);
  if (!bot || !target)
    throw new Error("Missing doubles intercept");
  const age = 481;
  const incoming = -ball.velocity.z;
  const expected = { ...bot };
  const relative = { ...target.ball.position, x: target.ball.position.x - origin };
  readShot(expected, relative, incoming, age, target.ticks, 10, 4);
  const plan = counterFor(
    target,
    READY,
    age,
    4,
    10,
    incoming,
    bot,
    {
      origin,
      lane: -0.56,
      observedTicks: 0,
    },
  );
  expect(bot).toEqual(expected);
  if (!plan)
    throw new Error("Missing doubles return");
  expect(Math.hypot(plan.speed.x, plan.speed.y, plan.speed.z)).toBeLessThanOrEqual(8);
  const [bounce, strike, landing] = replayContacts(ball, plan, age, origin);
  if (!bounce || !strike || !landing)
    throw new Error("Expected a bounce, paddle strike and landing");
  expect(bounce.kind).toBe("table");
  expect(strike.kind).toBe("paddle");
  expect(landing.kind).toBe("table");
  expect(landing.point.z).toBeGreaterThan(0);
  return landing.point.x;
}

test("a doubles bot takes pace off a drive and keeps its chosen lane", () => {
  const x = defend(
    {
      position: { x: 0.416, y: 0.983, z: 1.401 },
      velocity: { x: -1.27, y: 2.26, z: -5.62 },
      angularVelocity: { x: -170, y: 0, z: 51 },
    },
    -0.38,
  );
  expect(x).toBeLessThan(-0.4);
});

test("a wide doubles receive can still be blocked when both drives are too fast", () => {
  const x = defend(
    {
      position: { x: 0.04, y: 1.04, z: 1.45 },
      velocity: { x: 1.7, y: 2.38, z: -5.55 },
      angularVelocity: { x: -180, y: 22, z: 21 },
    },
    0.38,
  );
  expect(Math.abs(x)).toBeLessThan(0.3);
});
