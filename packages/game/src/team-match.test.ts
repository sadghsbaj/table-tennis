import { expect, test } from "vitest";

import { awardPoint, servingSeat, startMatch, type Side } from "./match";
import { createTeamMatch, stepTeamRally, teamHand, type TeamRally } from "./team-rally";
import type { CourtContact } from "./bounce";

function tick(state: TeamRally, push = 0): CourtContact[] {
  const from = state.pair.local.hand.blade;
  const to = teamHand(
    state,
    { block: true },
    {
      movement: { right: 0, forward: 0 },
      paddle: { right: 0, forward: state.age === 22 ? push : 0 },
      primary: { pressed: state.age === 1, held: false, released: false },
    },
  );
  return stepTeamRally(state, { from, to });
}

function serve(state: TeamRally, push = 110): CourtContact[] {
  const hits: CourtContact[] = [];
  for (let t = 0; t < 300 && state.service?.phase !== "live" && !state.outcome; t++)
    hits.push(...tick(state, push));
  return hits;
}

test.each(
  ["player", "bot"] as const,
)("all four seats serve twice and rotate every point from deuce, %s first", (first: Side) => {
  let score = startMatch({ difficulty: "Hard", first });
  const order = first === "player"
    ? ["home:1", "away:1", "home:2", "away:2"]
    : ["away:1", "home:1", "away:2", "home:2"];
  for (let point = 0; point < 28; point++) {
    const state = createTeamMatch(score);
    const seat = order[point < 20 ? Math.floor(point % 8 / 2) : (point - 18) % 4];
    expect(state.service?.seat).toBe(seat);
    const hits = serve(state);
    expect(hits.map((hit) => hit.kind)).toEqual(["paddle", "table", "table"]);
    expect(hits[0]).toMatchObject({ seat });
    const sign = score.server === "player" ? 1 : -1;
    expect(Math.sign(hits[1]?.point.z ?? 0)).toBe(sign);
    expect(Math.sign(hits[2]?.point.z ?? 0)).toBe(-sign);
    expect(state.phase).toBe("open");
    expect(state.match).toBe(score);
    score = awardPoint(score, point % 2 ? "player" : "bot");
  }
  expect(score.winner).toBeUndefined();
  score = awardPoint(score, first);
  const last = servingSeat(score);
  score = awardPoint(score, first);
  expect(score.winner).toBe(first);
  expect(servingSeat(score)).toBe(last);
});

test("a let repeats the same seat while a missed second serve changes teams", () => {
  const match = awardPoint(startMatch({ first: "player", difficulty: "Medium" }), "bot");
  const state = createTeamMatch(match);
  state.pair.local.player.position.x = 0;
  expect(serve(state, 1250).map((hit) => hit.kind)).toEqual(["paddle", "table", "cord", "table"]);
  expect(state.outcome).toBe("Let");
  expect(state.match).toBe(match);
  for (let t = 0; t < 160 && state.feed === 1; t++)
    tick(state);
  expect(state.service?.seat).toBe("home:1");
  serve(state, 0);
  expect(state.outcome).toBe("Missed serve");
  expect(state.match).toMatchObject({ player: 0, bot: 2, server: "bot" });
  for (let t = 0; t < 160 && state.feed === 2; t++)
    tick(state);
  expect(state.service?.seat).toBe("away:1");
  expect(state.match?.bot).toBe(2);
});

test.each(["player", "bot"] as const)("a legal bounce wins for %s, an overhit loses", (
  last: Side,
) => {
  for (const bounced of [true, false]) {
    const state = createTeamMatch(startMatch({ first: last, difficulty: "Easy" }));
    if (!state.service)
      throw new Error("Missing doubles serve");
    state.service.phase = "live";
    state.phase = bounced ? "open" : "waiting";
    const direction = last === "player" ? -1 : 1;
    state.ball.position = { x: 0, y: 1.15, z: 2.45 * direction };
    state.ball.velocity.z = direction * 7;
    tick(state);
    expect(state.match?.[last]).toBe(Number(bounced));
    expect(state.match?.point === last).toBe(bounced);
  }
});

test("a complete match freezes on game point and cannot award twice", () => {
  const state = createTeamMatch(startMatch({ first: "bot", difficulty: "Hard" }));
  const servers = new Set<string>();
  for (let t = 0; t < 30000 && !state.match?.winner; t++) {
    if (state.service)
      servers.add(state.service.seat);
    tick(state, 105);
  }
  expect(servers.size).toBe(4);
  expect(state.best).toBeGreaterThan(2);
  expect(state.match?.winner).toBeDefined();
  const frozen = structuredClone(state);
  for (let t = 0; t < 200; t++)
    stepTeamRally(state, { from: state.localPose.blade, to: state.localPose.blade });
  expect(state).toEqual(frozen);
});

test("waiting for a human toss cannot time out an unplayed serve", () => {
  const match = startMatch({ difficulty: "Hard", first: "player" });
  const state = createTeamMatch(match);
  state.age = 500;
  tick(state);
  expect(state.service?.phase).toBe("ready");
  expect(state.match).toBe(match);
  expect(state.outcome).toBeUndefined();
});
