import { expect, test } from "vitest";

import { createDuel, duelPose, stepDuel, type SeatInput } from "./duel";
import { DuelOpponent } from "./duel-opponent";
import { DuelProbe } from "./duel-probe";
import { SIMULATION_HZ } from "./world";
import type { CourtContact } from "./bounce";
import type { BallState } from "./state";

function idle(): SeatInput {
  return {
    block: true,
    manual: false,
    primary: { pressed: false, released: false, held: false },
    movement: { right: 0, forward: 0 },
    paddle: { right: 0, forward: 0 },
  };
}

test("the two seats move in their own frame and only the server can toss", () => {
  const state = createDuel("away");
  const home = idle();
  const away = idle();
  home.primary.pressed = true;
  home.movement.right = away.movement.right = 1;
  for (let i = 0; i < 20; i++)
    stepDuel(state, { home, away });
  const a = duelPose(state.home);
  const b = duelPose(state.away);
  expect(a.x).toBeGreaterThan(0.1);
  expect(b.x).toBe(-a.x);
  expect(state.ball.position.x).toBe(b.x);
  expect(state.service.phase).toBe("ready");
  away.primary.pressed = true;
  stepDuel(state, { home, away });
  expect(state.service.phase).toBe("toss");
  expect(state.ball.velocity.y).toBeGreaterThan(0);
});

test("swapping input streams rotates serves, spin and both live returns together", () => {
  const a = createDuel("home");
  const b = createDuel("away");
  const server = new DuelOpponent();
  const receiver = new DuelOpponent();
  const seats = [];
  for (let tick = 0; tick < 650 && a.returns < 4 && !a.outcome; tick++) {
    const home = server.sample(a, "home");
    const away = receiver.sample(a, "away");
    const first = stepDuel(a, { home, away });
    const second = stepDuel(b, { home: away, away: home });
    for (const hit of first)
      if (hit.kind === "paddle")
        seats.push(hit.seat);
    expect(second.map((hit) => hit.kind)).toEqual(first.map((hit) => hit.kind));
    for (const key of ["position", "velocity", "angularVelocity"] as const) {
      expect(a.ball[key].x).toBeCloseTo(-b.ball[key].x, 7);
      expect(a.ball[key].y).toBeCloseTo(b.ball[key].y, 7);
      expect(a.ball[key].z).toBeCloseTo(-b.ball[key].z, 7);
    }
  }
  expect(seats.length).toBeGreaterThanOrEqual(5);
  for (const [index, seat] of seats.entries())
    expect(seat).toBe(index % 2 ? "away:1" : "home:1");
  expect(a.returns).toBeGreaterThanOrEqual(4);
  expect(a.returns).toBe(b.returns);
  expect(a.match.player).toBe(b.match.bot);
  expect(a.outcome).toBeUndefined();
});

test.each(["Direct", "Mixed", "Stress"] as const)("complete game over %s links", (profile) => {
  const probe = new DuelProbe(profile);
  const { live, replay } = probe;
  const home = new DuelOpponent();
  const away = new DuelOpponent();
  const servers = new Set();
  for (let tick = 0; tick < 18000 && !live.match.winner; tick++) {
    servers.add(live.service.seat);
    const inputs = { home: home.sample(live, "home"), away: away.sample(live, "away") };
    // Play two returns, then run one player out of position. Alternate
    // who misses up to deuce and finish with two away points.
    if (live.returns >= 2) {
      const leaving = live.feed % 2 || live.match.player >= 10 ? inputs.home : inputs.away;
      leaving.movement = { right: 1, forward: 0 };
      leaving.paddle = { right: 10, forward: 0 };
    }
    probe.step(inputs);
  }
  expect(servers.size).toBe(2);
  expect(live.match).toMatchObject({ winner: "bot", player: 10, bot: 12 });
  expect(probe.blue.landed).toBeGreaterThanOrEqual(22);
  expect(probe.blue.missed).toBe(10);
  expect(probe.blue.out + probe.blue.short).toBe(0);
  expect(probe.lag).toBe(0);
  expect(probe.mismatches).toBe(0);
  expect(replay).toEqual(live);
  if (profile === "Direct")
    expect(probe.peak).toBe(0);
  else
    expect(probe.peak).toBeGreaterThan(profile === "Mixed" ? 30 : 200);
});

test("queued inputs survive mouse buffer reuse and score divergence is detected", () => {
  const probe = new DuelProbe("Stress");
  const home = idle();
  home.paddle.flip = true;
  home.manual = true;
  home.movement.right = 1;
  probe.step({ home, away: idle() });
  home.paddle.flip = false;
  home.movement.right = 0;
  for (let i = 0; i < SIMULATION_HZ; i++)
    probe.step({ home, away: idle() });
  expect(probe.replay.tick).toBeGreaterThan(0);
  expect(probe.mismatches).toBe(0);
  probe.replay.match.bot++;
  for (let i = 0; i < SIMULATION_HZ; i++)
    probe.step({ home, away: idle() });
  expect(probe.mismatches).toBeGreaterThan(0);
});

test("neither seat forfeits a point while waiting for the toss", () => {
  for (const first of ["home", "away"] as const) {
    const state = createDuel(first);
    for (let i = 0; i < 6 * SIMULATION_HZ; i++)
      stepDuel(state, { home: idle(), away: idle() });
    expect(state.feed).toBe(1);
    expect(state.outcome).toBeUndefined();
    expect(state.service.phase).toBe("ready");
    expect(state.match).toMatchObject({ player: 0, bot: 0 });
  }
});

test("an idle soft block and the blue paddle can exchange several ordinary balls", () => {
  const state = createDuel();
  const blue = new DuelOpponent();
  for (let tick = 0; tick < 650 && !state.outcome && state.returns < 4; tick++)
    stepDuel(state, { home: idle(), away: blue.sample(state, "away") });
  expect(state.returns).toBe(4);
  expect(state.outcome).toBeUndefined();
});

function contactLabel(hit: CourtContact): string {
  if (hit.kind === "table")
    return hit.point.z < 0 ? "away" : "home";
  return hit.kind === "paddle" ? hit.seat ?? "unknown" : hit.kind;
}

test.each([20, 300])("blue returns a %i-count serve cleanly across the net", (travel) => {
  const state = createDuel("home");
  const blue = new DuelOpponent();
  const sequence: string[] = [];
  for (let tick = 0; tick < 400 && !state.outcome && !state.returns; tick++) {
    const home = idle();
    home.primary.pressed = tick === 45;
    if (tick >= 65 && tick < 73)
      home.paddle.forward = travel / 8;
    const hits = stepDuel(state, { home, away: blue.sample(state, "away") });
    sequence.push(...hits.map(contactLabel));
  }
  expect(sequence).toEqual(["home:1", "home", "away", "away:1", "home"]);
});

function receive(ball: BallState): string[] {
  const state = createDuel("home");
  state.age = 300;
  state.ball = ball;
  state.service.phase = "live";
  const blue = new DuelOpponent();
  const sequence: string[] = [];
  for (let tick = 0; tick < 250 && !state.outcome; tick++) {
    const hits = stepDuel(state, { home: idle(), away: blue.sample(state, "away") });
    sequence.push(...hits.map(contactLabel));
    if (!state.struck && state.phase === "open")
      break;
  }
  return sequence;
}

test("blue meets a flat return before it drops below the blade", () => {
  expect(
    receive({
      position: { x: -0.037, y: 0.928, z: 1.263 },
      velocity: { x: -0.513, y: 1.404, z: -5.398 },
      angularVelocity: { x: 43, y: -11, z: 9 },
    }),
  ).toEqual(["away", "away:1", "home"]);
});

// Each of these once went long with the same fixed forward swipe.
test.each([
  [3.5, 2.3, 45],
  [4, 2, 0],
  [5, 2.4, -50],
  [8.5, 1.5, -110],
  [9, 1.4, -180],
  [10, 1.1, -110],
])("blue keeps a %i m/s return on the table (rise %f, spin %i)", (speed, rise, spin) => {
  expect(
    receive({
      position: { x: 0, y: 1.04, z: 1.45 },
      velocity: { x: 0, y: rise, z: -speed },
      angularVelocity: { x: spin, y: 0, z: 0 },
    }),
  ).toEqual(["away", "away:1", "home"]);
});

test("blue can lift a short backspin block and steer a wide shot inwards", () => {
  expect(
    receive({
      position: { x: -0.004, y: 0.994, z: 1.451 },
      velocity: { x: -0.045, y: 2.363, z: -3.404 },
      angularVelocity: { x: 85.74, y: 11.846, z: 0.566 },
    }),
  ).toEqual(["away", "away:1", "home"]);
  expect(
    receive({
      position: { x: 0.046, y: 0.968, z: 1.487 },
      velocity: { x: -1.313, y: 2.201, z: -5.094 },
      angularVelocity: { x: 55, y: -30.65, z: 9.876 },
    }),
  ).toEqual(["away", "away:1", "home"]);
});

test("blue steps in for a low block but a fast angle can still beat the reach", () => {
  expect(
    receive({
      position: { x: -0.164, y: 0.971, z: 1.509 },
      velocity: { x: 0.12, y: 2.054, z: -4.1 },
      angularVelocity: { x: 56, y: 8, z: 10 },
    }),
  ).toEqual(["away", "away:1", "home"]);
  expect(
    receive({
      position: { x: 0, y: 1.096, z: 1.45 },
      velocity: { x: 2.5, y: 0.94, z: -9 },
      angularVelocity: { x: -103, y: 0, z: 0 },
    }),
  ).toEqual(["away"]);
});

// Feed the same topspin ball to either seat. Leave just enough room for
// depth control at the table, at ready depth and after stepping back.
function returnDepth(side: "home" | "away", feet: number, push: number): number | undefined {
  const sign = side === "home" ? 1 : -1;
  const state = createDuel(side === "home" ? "away" : "home");
  state.age = 300;
  state.service.phase = "live";
  state[side].player.position.z = feet;
  state.ball = {
    position: { x: 0, y: 1, z: -1.38 * sign },
    velocity: { x: 0, y: 2.3, z: 5.25 * sign },
    angularVelocity: { x: 210 * sign, y: 0, z: 0 },
  };
  const input = { home: idle(), away: idle() };
  for (let tick = 0; tick < 200 && !state.outcome; tick++) {
    if (sign * state.ball.position.z > feet - 0.54)
      input[side].paddle.forward = push;
    for (const hit of stepDuel(state, input))
      if (hit.kind === "table" && sign * hit.point.z < 0)
        return -sign * hit.point.z;
  }
}

test.each([1.5, 1.87, 2.1])("both seats can dose a spinning return from %i m", (feet) => {
  for (const seat of ["home", "away"] as const) {
    const soft = returnDepth(seat, feet, 0);
    const drive = returnDepth(seat, feet, 45);
    expect(soft).toBeGreaterThan(0.35);
    expect(drive).toBeGreaterThan((soft ?? 0) + 0.15);
    expect(drive).toBeLessThan(1.37);
    expect(returnDepth(seat, feet, 180)).toBeUndefined();
  }
});
