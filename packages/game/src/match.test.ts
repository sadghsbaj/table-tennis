import { expect, test } from "vitest";

import { awardPoint, startMatch, type Side } from "./match";
import { createRallyHand } from "./rally";
import { createGameState } from "./state";
import { createTraining, stepTraining, stepTrainingHand, type Training } from "./training";

test.each(["player", "bot"] as const)("two serves each from %s with single turns at deuce", (
  first: Side,
) => {
  let score = startMatch({ difficulty: "Medium", first });
  const other = first === "player" ? "bot" : "player";
  for (let i = 0; i < 20; i++) {
    expect(score.server).toBe(i % 4 < 2 ? first : other);
    score = awardPoint(score, i % 2 ? "bot" : "player");
  }
  expect(score.botServes).toBe(10);
  expect(score.server).toBe(first);
  for (let i = 0; i < 4; i++) {
    score = awardPoint(score, "player");
    expect(score.server).toBe(other);
    expect(score.winner).toBeUndefined();
    score = awardPoint(score, "bot");
    expect(score.server).toBe(first);
  }
  score = awardPoint(awardPoint(score, other), other);
  expect(score.winner).toBe(other);
  expect(score[other]).toBe(16);
  expect(awardPoint(score, first)).toBe(score);
});

function live(last: Side): Training {
  const state = createTraining(undefined, 0, startMatch({ difficulty: "Easy", first: "player" }));
  if (!state.service)
    throw new Error("Missing match serve");
  state.service.phase = "live";
  state.struck = last === "player";
  return state;
}

test(
  "a cord in a rally stays live through the next bounce and scores once on the second",
  () => {
    const state = live("player");
    state.ball.position = { x: 0, y: 0.955, z: 0.2 };
    state.ball.velocity.z = -3;
    const contacts: string[] = [];
    for (let tick = 0; tick < 130 && !state.outcome; tick++) {
      for (const hit of stepTraining(state)) {
        contacts.push(hit.kind);
        if (contacts.length < 3)
          expect(state.match?.player).toBe(0);
      }
    }
    expect(contacts).toEqual(["cord", "table", "table"]);
    expect(state.match?.player).toBe(1);
    while (state.age < state.restartAt)
      stepTraining(state);
    stepTraining(state);
    expect(state.match?.player).toBe(1);
    expect(state.match?.server).toBe("player");
  },
);

test.each(
  [
    ["player", 0, 0.84, 0.1, -3, "bot"],
    ["player", 0, 0.81, 0.7, -1, "bot"],
    ["player", 1, 0.8, -0.6, -2, "bot"],
    ["bot", 0, 1.3, 2.4, 8, "player"],
    ["bot", 0, 0.81, -0.7, 1, "player"],
    ["bot", 0, 0.84, -0.1, 3, "player"],
  ] as const,
)("last hitter %s at (%s,%s,%s) moving at %s awards %s", (
  hitter: Side,
  x: number,
  y: number,
  z: number,
  speed: number,
  point: Side,
) => {
  const state = live(hitter);
  state.ball.position = { x, y, z };
  state.ball.velocity = { x: 0, y: -1, z: speed };
  for (let i = 0; i < 100 && !state.outcome; i++)
    stepTraining(state);
  expect(state.match?.point).toBe(point);
});

test(
  "a real let at game point repeats the server and a fault awards the game to the receiver",
  () => {
    const score = startMatch({ difficulty: "Hard", first: "bot" });
    score.bot = 10;
    score.player = 9;
    score.server = "player";
    const state = createTraining(undefined, 0, score);
    const seat = createGameState("singles").home.at(0);
    if (!seat)
      throw new Error("Missing player");
    const player = seat;
    const hand = createRallyHand(player);
    function serve(forward: number): void {
      for (let i = 0; i < 280 && !state.outcome; i++) {
        const from = hand.blade;
        const to = stepTrainingHand(
          state,
          hand,
          player,
          { block: true },
          {
            movement: { right: 0, forward: 0 },
            paddle: { right: 0, forward: i === 20 ? forward : 0 },
            primary: { pressed: i === 0, held: false, released: false },
          },
        );
        stepTraining(state, { from, to });
      }
    }
    serve(1250);
    expect(state.outcome).toBe("Let");
    expect(state.decision).toEqual({ at: state.age, winner: undefined });
    expect(state.match).toBe(score);
    for (let i = 0; i < 150 && state.feed === 1; i++)
      stepTraining(state);
    expect(state.service?.server).toBe("player");
    expect(state.decision).toBeUndefined();
    serve(0);
    expect(state.decision).toEqual({ at: state.age, winner: "bot" });
    expect(state.match?.bot).toBe(11);
    expect(state.match?.winner).toBe("bot");
    for (let i = 0; i < 240; i++)
      stepTraining(state);
    expect(state.feed).toBe(2);
    expect(state.match?.bot).toBe(11);
  },
);

test("a player winner closes the game at 11–9 and stops the next feed", () => {
  const state = live("player");
  if (!state.match)
    throw new Error("Missing score");
  state.match = { ...state.match, player: 10, bot: 9 };
  state.bounced = true;
  state.ball.position = { x: 0, y: 1, z: -2 };
  state.ball.velocity.z = -8;
  for (let i = 0; i < 240; i++)
    stepTraining(state);
  expect(state.match.winner).toBe("player");
  expect(state.decision).toEqual({ at: state.age, winner: "player" });
  expect(state.match.player).toBe(11);
  expect(state.feed).toBe(1);
});

test.each(
  [[-1, "player"], [-1.6, "bot"]] as const,
)("a body contact at z=%s awards the point to %s", (z: number, point: Side) => {
  const state = live("player");
  state.ball.position = { x: 0, y: 1, z: z + 0.12 };
  state.ball.velocity.z = -5;
  const segment = { a: { x: 0, y: 0.9, z }, b: { x: 0, y: 1.1, z } };
  for (let i = 0; i < 5 && !state.outcome; i++)
    stepTraining(
      state,
      undefined,
      () => [{ part: "arm", radius: 0.05, from: segment, to: segment }],
    );
  expect(state.match?.point).toBe(point);
  expect(state.outcome).toBe(point === "player" ? "Obstruction" : "Long");
});
