import { expect, test } from "vitest";

import { createDuel, duelPose, stepDuel, type SeatInput } from "./duel";
import { DuelOpponent, DuelProbe } from "./duel-probe";
import { SIMULATION_HZ } from "./world";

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
  for (let tick = 0; tick < 500 && !a.outcome; tick++) {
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
  expect(seats).toEqual(["home:1", "away:1", "home:1"]);
  expect(a.returns).toBeGreaterThanOrEqual(2);
  expect(a.match.player).toBe(1);
  expect(b.match.bot).toBe(1);
});

test.each(["Direct", "Mixed", "Stress"] as const)("complete game over %s links", (profile) => {
  const probe = new DuelProbe(profile);
  const { live, replay } = probe;
  const home = new DuelOpponent();
  const away = new DuelOpponent();
  const servers = new Set();
  for (let tick = 0; tick < 18000 && !live.match.winner; tick++) {
    servers.add(live.service.seat);
    // Stop returning on one side at deuce so two identical scripts
    // cannot exchange service winners forever.
    const yielding = live.match.player >= 10 && live.service.phase === "live";
    probe.step({
      home: yielding
        ? { ...idle(), movement: { right: 1, forward: 0 } }
        : home.sample(live, "home"),
      away: away.sample(live, "away"),
    });
  }
  expect(servers.size).toBe(2);
  expect(live.match.player).toBeGreaterThanOrEqual(10);
  expect(live.match.winner).toBeDefined();
  expect(Math.abs(live.match.player - live.match.bot)).toBeGreaterThanOrEqual(2);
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
