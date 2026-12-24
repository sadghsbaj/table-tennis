import { expect, test } from "vitest";

import {
  createGameState,
  createRallyHand,
  createTraining,
  SIMULATION_HZ,
  stepTraining,
  stepTrainingHand,
  type CourtContact,
  type PlayerState,
  type RallyHand,
  type TickInput,
  type Training,
} from "./index";

function session(): {
  match: Training;
  hand: RallyHand;
  player: PlayerState;
  step(right?: number, forward?: number, walking?: number): void;
  hits: CourtContact[];
} {
  const match = createTraining();
  const player = createGameState("singles").home[0];
  if (!player)
    throw new Error("Missing practice player");
  const hand = createRallyHand(player);
  const hits: CourtContact[] = [];
  function step(right = 0, forward = 0, walking = 0): void {
    const input: TickInput = {
      movement: { right: 0, forward: walking },
      paddle: { right, forward },
      primary: { held: false, pressed: false, released: false },
    };
    const from = hand.blade;
    const to = stepTrainingHand(match, hand, player, { block: true }, input);
    hits.push(...stepTraining(match, { from, to }));
  }
  return { match, hand, step, hits, player };
}

test(
  "the same ball alternates legal bounces and physical paddle contacts over a long rally",
  () => {
    const { match, hand, step, hits } = session();
    const ball = match.ball;
    for (let tick = 0; tick < 30 * SIMULATION_HZ && !match.outcome; tick++) {
      // Move the mouse to the projected lane once as the ball crosses the net.
      const { position, velocity } = ball;
      const crossing = velocity.z > 0 && position.z >= 0 && position.z < velocity.z / SIMULATION_HZ;
      const lane = position.x + velocity.x * (1.38 - position.z) / velocity.z;
      step(crossing ? Math.round((lane - hand.paddle.target.x) / 0.00125) : 0);
    }
    expect(match.outcome).toBeUndefined();
    expect(match.feed).toBe(1);
    expect(match.ball).toBe(ball);
    expect(match.returns).toBeGreaterThanOrEqual(15);
    expect(match.best).toBe(match.returns);
    const lanes: number[] = [];
    for (const [index, hit] of hits.entries()) {
      const home = index % 4 < 2;
      expect(hit.kind).toBe(index % 2 === 0 ? "table" : "paddle");
      expect(hit.point.z > 0).toBe(home);
      if (hit.kind !== "paddle")
        continue;
      expect(hit.incoming.velocity.z > 0).toBe(home);
      expect(hit.outgoing.velocity.z < 0).toBe(home);
      if (home)
        lanes.push(hit.point.x);
      else
        expect(hit.offset).toBeLessThan(0.01);
    }
    expect(Math.min(...lanes)).toBeLessThan(-0.2);
    expect(Math.max(...lanes)).toBeGreaterThan(0.2);
  },
);

test.each([-1, 1])("a gentle diagonal push from a steady block keeps playing to side %i", (
  direction: number,
) => {
  for (const start of [165, 168, 171]) {
    const { match, step, hits } = session();
    for (let tick = 0; tick < 520; tick++) {
      const pushing = tick >= start && tick < start + 12;
      step(pushing ? 6 * direction : 0, pushing ? 4 : 0);
    }
    expect(match.returns).toBe(2);
    expect((hits.at(2)?.point.x ?? 0) * direction).toBeGreaterThan(0.025);
  }
});

test("a cross-court brush pulls the partner wide, then the hand recovers for a block", () => {
  const { match, hand, step, hits } = session();
  step();
  step(0, -110);
  for (let tick = 2; tick < 530; tick++) {
    const dx = tick >= 171 && tick < 180 ? 16 : 0;
    step(dx, tick >= 165 && tick < 189 ? 32 : 0);
  }
  expect(hits[3]?.kind).toBe("paddle");
  expect(hits[3]?.point.x).toBeGreaterThan(0.75);
  expect(match.returns).toBe(2);
  expect(hand.paddle.target.x).toBeCloseTo(0, 3);
  expect(hand.paddle.target.z).toBeCloseTo(-0.33, 3);
});

test("moving the mouse during recovery keeps the new target when the mouse stops", () => {
  const { match, hand, step } = session();
  for (let i = 0; i < 210; i++)
    step();
  expect(match.recovery).toBeDefined();
  step(-70, -50);
  const target = { ...hand.paddle.target };
  expect(target.x).toBeLessThan(-0.08);
  expect(target.z).toBeGreaterThan(-0.3);
  for (let i = 0; i < 50; i++)
    step();
  expect(hand.paddle.target).toEqual(target);
});

test(
  "a wide ball beats a stationary hand, with one new feed and the best run retained",
  () => {
    const { match, step } = session();
    const first = match.ball;
    for (let i = 0; i < 12 * SIMULATION_HZ && !match.outcome; i++)
      step();
    expect(match.outcome).toBe("Miss");
    expect(match.returns).toBe(4);
    expect(match.ball).toBe(first);
    for (let i = 0; i < SIMULATION_HZ; i++)
      step();
    expect(match.ball).not.toBe(first);
    expect(match.feed).toBe(2);
    expect(match.outcome).toBeUndefined();
    expect(match.returns).toBe(0);
    expect(match.best).toBe(4);
    expect(match.age).toBeLessThan(0);
  },
);

test.each(
  [
    ["Net", 0, 0.84, 0.1, -3],
    ["Too short", 0, 0.81, 0.7, -1],
    ["Too short", 0, 0.79, 1.65, -0.5],
    ["Too short", 0, 1.2, 2.2, 4],
    ["Long", 0, 0.8, -1.7, -3],
    ["Wide", 1, 0.8, -0.6, -2],
  ] as const,
)("a %s return ends the rally without a point or another hit", (
  outcome: string,
  x: number,
  y: number,
  z: number,
  speed: number,
) => {
  const match = createTraining();
  match.age = 1;
  match.struck = true;
  match.ball.position = { x, y, z };
  match.ball.velocity = { x: 0, y: -1, z: speed };
  for (let i = 0; i < 40; i++)
    stepTraining(match);
  expect(match.outcome).toBe(outcome);
  expect(match.returns).toBe(0);
  expect(match.best).toBe(0);
});

test("a fast drive beyond the far end is long even while it is still high", () => {
  const match = createTraining();
  match.age = 1;
  match.struck = true;
  match.ball.position = { x: 0, y: 1.2, z: -1.9 };
  match.ball.velocity = { x: 0, y: 0, z: -8 };
  for (let i = 0; i < 5; i++)
    stepTraining(match);
  expect(match.outcome).toBe("Long");
  expect(match.returns).toBe(0);
});

test("a short ball the partner cannot reach counts once on the far half", () => {
  const match = createTraining();
  match.age = 1;
  match.struck = true;
  match.ball.position = { x: 0, y: 0.81, z: -0.2 };
  match.ball.velocity = { x: 0, y: -1, z: -0.4 };
  for (let i = 0; i < 70; i++)
    stepTraining(match);
  expect(match.outcome).toBe("Winner");
  expect(match.returns).toBe(1);
});

test.each([[1, 0, 0], [0, -2, 0], [20, 0, 0.025]] as const)(
  "a correction of %i right and %i forward leaves enough recovery for the next block",
  (right: number, forward: number, expectedX: number) => {
    const { match, hand, step } = session();
    step(0, -110);
    for (let tick = 1; tick < 198; tick++)
      step(0, tick >= 165 && tick < 189 ? 38 : 0);
    step(right, forward);
    for (let tick = 199; tick < 275; tick++)
      step();
    expect(hand.paddle.target.z).toBeCloseTo(-0.33, 3);
    expect(hand.paddle.target.x).toBeCloseTo(expectedX, 3);
    for (let tick = 275; tick < 520; tick++)
      step();
    expect(match.returns).toBe(2);
  },
);

test("a late reach across the elbow keeps a full face through contact", () => {
  for (const start of [141, 148, 153]) {
    const { player, step, hits, match, hand } = session();
    player.position.x = -0.3;
    for (let tick = 0; tick < 300; tick++)
      step(tick >= start && tick < start + 20 ? 12 : 0);
    const rubber = hits.at(1);
    if (rubber?.kind !== "paddle")
      throw new Error("Missing return");
    expect(rubber.rim).toBe(false);
    expect(hand.paddle.turn).toBe(0);
    expect(Math.abs(rubber.normal.z)).toBeGreaterThan(0.98);
    expect(match.returns).toBe(1);
  }
});

test("the player can settle a block near the table or while moving back", () => {
  for (const close of [true, false]) {
    const { player, step, hits, match } = session();
    if (close)
      player.position.z = 1.55;
    for (let tick = 0; tick < 800; tick++)
      step(0, close && tick === 1 ? -10 : 0, !close && tick >= 145 && tick < 182 ? -1 : 0);
    expect(hits.slice(0, 4).map((hit) => hit.kind)).toEqual(["table", "paddle", "table", "paddle"]);
    expect(match.returns).toBeGreaterThanOrEqual(3);
  }
});
