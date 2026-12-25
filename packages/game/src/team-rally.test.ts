import { expect, test } from "vitest";

import { createTeamRally, stepTeamRally, teamHand, type TeamRally } from "./team-rally";
import type { CourtContact } from "./bounce";
import type { Difficulty } from "./match";
import type { SeatId } from "./paddle-contact";

function tick(state: TeamRally, right = 0): CourtContact[] {
  const from = state.pair.local.hand.blade;
  const to = teamHand(
    state,
    { block: true },
    {
      movement: { right, forward: 0 },
      paddle: { right: 0, forward: 0 },
      primary: { pressed: false, released: false, held: false },
    },
  );
  return stepTeamRally(state, { from, to });
}

function rally(difficulty: Difficulty): Record<SeatId, number> {
  const state = createTeamRally(difficulty);
  const fastest: Record<SeatId, number> = { "home:1": 0, "home:2": 0, "away:1": 0, "away:2": 0 };
  let separation = Infinity;
  let bounce = false;
  let home = true;
  let feed = 1;
  for (let t = 0; t < 5800; t++) {
    const hits = tick(state);
    separation = Math.min(separation, state.right.pose.x - state.left.pose.x);
    if (feed !== state.feed) {
      home = true;
      bounce = false;
      feed = state.feed;
    }
    for (const hit of hits) {
      bounce = bounce || hit.kind === "table" || hit.kind === "edge";
      if (hit.kind !== "paddle")
        continue;
      if (!hit.seat)
        throw new Error("Missing doubles hitter");
      expect(bounce).toBe(true);
      expect(hit.seat.startsWith("home")).toBe(home);
      home = !home;
      bounce = false;
      const speed = Math.abs(hit.outgoing.velocity.z);
      fastest[hit.seat] = Math.max(fastest[hit.seat], speed);
    }
  }
  expect(separation).toBeGreaterThan(0.5);
  expect(state.best).toBeGreaterThan(3);
  expect(Math.min(...Object.values(fastest))).toBeGreaterThan(0);
  return fastest;
}

test("all four seats rally and all three bots attack faster at higher difficulty", () => {
  const easy = rally("Easy");
  const medium = rally("Medium");
  const hard = rally("Hard");
  for (const id of ["home:2", "away:1", "away:2"] as const) {
    expect(medium[id]).toBeGreaterThan(easy[id]);
    expect(hard[id]).toBeGreaterThan(medium[id]);
  }
});

test(
  "a body stop on either side restarts with a new feeder and preserves the best rally",
  () => {
    for (const away of [false, true]) {
      const state = createTeamRally("Hard");
      state.age = 10;
      state.best = 9;
      state.struck = away;
      state.phase = "open";
      const sign = away ? -1 : 1;
      const pose = away ? state.right.pose : state.localPose;
      state.ball.position = { x: pose.x, y: 1.21, z: sign * 1.53 };
      state.ball.velocity.z = sign * 6;
      for (let t = 0; t < 12 && !state.outcome; t++)
        tick(state);
      expect(state.outcome).toBe("Body");
      expect(state.ball.velocity.z * sign).toBeLessThan(0);
      for (let t = 0; t < 130; t++)
        tick(state);
      expect(state.feed).toBe(2);
      expect(state.right.opening).toBe(true);
      expect(state.best).toBe(9);
      expect(state.returns).toBe(0);
      expect(state.difficulty).toBe("Hard");
    }
  },
);

test("crossing behind a teammate and replaying the same inputs gives the same rally", () => {
  const state = createTeamRally();
  for (let t = 0; t < 52; t++)
    tick(state, 1);
  expect(state.pair.bot.side).toBe(-1);
  const copy = structuredClone(state);
  for (let t = 0; t < 480; t++) {
    tick(state);
    tick(copy);
  }
  expect(state.mate.origin).toBeLessThan(0);
  expect(state).toEqual(copy);
});
