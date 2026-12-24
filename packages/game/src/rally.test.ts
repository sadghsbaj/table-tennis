import { expect, test } from "vitest";

import {
  CLASSIC,
  createBallMachine,
  createGameState,
  createRallyHand,
  FOOTWORK,
  RALLY,
  stepBallMachine,
  stepRallyHand,
  type CourtContact,
  type PlayerState,
  type RallyControls,
  type TickInput,
} from "./index";

function home(): PlayerState {
  const player = createGameState("singles").home[0];
  if (!player)
    throw new Error("Missing practice player");
  return player;
}

function input(right = 0, forward = 0, held = false): TickInput {
  return {
    movement: { right: 0, forward: 0 },
    paddle: { right, forward },
    primary: { held, pressed: false, released: false },
  };
}

interface Stroke {
  profile?: RallyControls;
  flip?: boolean;
  depth?: number;
  turn?: number;
  x?: number;
  power?: number;
  pull?: number;
  start?: number;
  swipe?: number;
  dx?: number;
  held?: boolean;
}

function motion(
  tick: number,
  {
    profile = RALLY,
    flip = false,
    turn,
    x = 0,
    power = 0,
    pull = power ? 110 : 0,
    start = 165,
    swipe = 168,
    dx = 0,
    held = false,
  }: Stroke,
): TickInput {
  const sample = input(
    tick >= swipe && tick < swipe + 4 ? dx : 0,
    tick >= start && tick < start + 24 ? power : 0,
    held,
  );
  if (tick === 1)
    sample.paddle = { right: x - (profile.centred ? 0 : 104), forward: -pull };
  if (tick === 5)
    sample.paddle.flip = flip;
  if (tick === 40 && turn)
    sample.turn = turn;
  return sample;
}

function play(stroke: Stroke): CourtContact[] {
  const { profile = RALLY, depth = 1.87 } = stroke;
  const player = home();
  player.position.z = depth;
  const hand = createRallyHand(player, profile);
  const machine = createBallMachine();
  const hits: CourtContact[] = [];
  for (let tick = 0; tick < 299; tick++) {
    const sample = motion(tick, stroke);
    const live = machine.age >= 0 && !machine.struck;
    const from = hand.blade;
    const to = stepRallyHand(hand, player, profile, sample, live ? machine.ball : undefined);
    hits.push(...stepBallMachine(machine, { from, to }));
  }
  return hits;
}

test(
  "a turn changes the available reach while the chosen central drive stays identical",
  () => {
    const straight = play({ power: 32 });
    for (const turn of [-1, 1]) {
      expect(play({ power: 32, turn })).toEqual(straight);
      const player = home();
      const hand = createRallyHand(player, RALLY);
      const initial = hand.blade;
      stepRallyHand(hand, player, RALLY, { ...input(), turn });
      for (let n = 0; n < 120; n++)
        stepRallyHand(hand, player, RALLY, input());
      expect(hand.blade).toEqual(initial);
      expect(player.yaw).toBeCloseTo(-turn * Math.PI / 15, 4);
      const limit = turn > 0 ? 0.72 : -0.5;
      for (let n = 0; n < 25; n++)
        stepRallyHand(hand, player, RALLY, input(100 * turn));
      expect((hand.blade.position.x - limit) * turn).toBeGreaterThan(0.08);
    }
  },
);

test("a settled block clears the net from all depths and cannot rescue a clear miss", () => {
  for (const depth of [FOOTWORK.near, 1.87, FOOTWORK.far]) {
    for (const flip of [true, false]) {
      const hits = play({ depth, flip });
      expect(hits.slice(0, 3).map((hit) => hit.kind)).toEqual(["table", "paddle", "table"]);
      expect(hits.at(2)?.point.z).toBeLessThan(-0.2);
      expect(hits.at(2)?.point.z).toBeGreaterThan(-0.5);
      expect(play({ depth, flip, x: 112 }).some((hit) => hit.kind === "paddle")).toBe(false);
    }
  }
  expect(play({ profile: { ...RALLY, block: false } }).at(2)?.point.z).toBeGreaterThan(0);
});

test("a small forward correction through contact keeps a settled block in play", () => {
  for (const start of [165, 170, 173]) {
    for (const power of [1, 2, 6]) {
      const bounce = play({ power, start, pull: 0 }).at(2);
      expect(bounce?.kind).toBe("table");
      expect(bounce?.point.z).toBeLessThan(-0.15);
    }
  }
});

test("the block adds no extra pace to a prepared push", () => {
  for (const power of [8, 18, 40, 68, 140]) {
    const hit = play({ power, start: 171 });
    expect(hit).toEqual(play({ profile: CLASSIC, power, start: 171 }));
  }
});

test.each([false, true])("an early or late brush still curves with flip=%s", (flip: boolean) => {
  for (const dir of [-1, 1]) {
    for (const swipe of [168, 171, 174]) {
      const hits = play({ flip, dx: 16 * dir, swipe, held: true, power: 32 });
      const strike = hits.at(1);
      const landing = hits.at(2);
      if (strike?.kind !== "paddle" || landing?.kind !== "table")
        throw new Error("Missing brush return");
      const { position, velocity } = strike.outgoing;
      const straight = position.x + velocity.x * (landing.point.z - position.z) / velocity.z;
      expect(landing.point.z).toBeLessThan(0);
      expect(dir * landing.point.x).toBeGreaterThan(0.2);
      expect(dir * (straight - landing.point.x)).toBeGreaterThan(0.04);
    }
  }
});

test("the modifier works with a block and leaves an ordinary diagonal available", () => {
  const brushed = play({ dx: 16, held: true }).at(1);
  const driven = play({ dx: 16, power: 32 }).at(1);
  expect(brushed?.outgoing.angularVelocity.y).toBeGreaterThan(80);
  expect(Math.abs(driven?.outgoing.angularVelocity.y ?? Infinity)).toBeLessThan(10);
  expect(play({ dx: 16, held: true, power: 32, x: 120 }).some((hit) => hit.kind === "paddle")).toBe(
    false,
  );
});

test("a pullback, release, flip or lost capture clears a prepared brush", () => {
  const ball = createBallMachine().ball;
  ball.position.z = 1.24;
  ball.velocity.z = 3;
  const flip = input(0, 0, true);
  flip.paddle.flip = true;
  for (const stop of [input(0, -10, true), input(), flip, undefined]) {
    const player = home();
    const hand = createRallyHand(player, RALLY);
    stepRallyHand(hand, player, RALLY, input(14, 15, true), ball);
    stepRallyHand(hand, player, RALLY, input(16, -1, true), ball);
    expect(hand.swipes).toEqual([14, 16]);
    stepRallyHand(hand, player, RALLY, stop, ball);
    expect(hand.swipes).toEqual([]);
    expect(hand.aiming).toBeNull();
  }
});
