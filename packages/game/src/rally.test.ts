import { expect, test } from "vitest";

import {
  createBallMachine,
  createGameState,
  createRallyHand,
  FOOTWORK,
  stepBallMachine,
  stepRallyHand,
  type CourtContact,
  type PlayerState,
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
  block?: boolean;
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
  side?: number;
  walk?: number;
}

function motion(
  tick: number,
  {
    flip = false,
    turn,
    x = 0,
    power = 0,
    pull = power ? 110 : 0,
    start = 165,
    swipe = 168,
    dx = 0,
    held = false,
    side = 0,
    walk = 0,
  }: Stroke,
): TickInput {
  const sample = input(
    tick >= swipe && tick < swipe + 4 ? dx : 0,
    tick >= start && tick < start + 24 ? power : 0,
    held,
  );
  if (tick >= walk)
    sample.movement.right = side;
  if (tick === 1)
    sample.paddle = { right: x, forward: -pull };
  if (tick === 5)
    sample.paddle.flip = flip;
  if (tick === 40 && turn)
    sample.turn = turn;
  return sample;
}

function play(stroke: Stroke): CourtContact[] {
  const { block = true, depth = 1.87 } = stroke;
  const player = home();
  player.position.z = depth;
  const hand = createRallyHand(player);
  const machine = createBallMachine();
  if (stroke.side)
    machine.feed = stroke.side > 0 ? 4 : 2;
  const hits: CourtContact[] = [];
  for (let tick = 0; tick < 299; tick++) {
    const sample = motion(tick, stroke);
    const live = machine.age >= 0 && !machine.struck;
    const from = hand.blade;
    const to = stepRallyHand(hand, player, { block }, sample, live ? machine.ball : undefined);
    hits.push(...stepBallMachine(machine, { from, to }, !!stroke.side));
  }
  return hits;
}

test.each([-1, 1])("turning towards %i steers blocks and drives on both faces", (turn: number) => {
  for (const flip of [true, false]) {
    for (const power of [0, 32]) {
      const bounce = play({ power, turn, flip }).at(2);
      if (bounce?.kind !== "table")
        throw new Error("Missing angled return");
      expect(bounce.point.x * turn).toBeGreaterThan(0.18);
      expect(bounce.point.z).toBeLessThan(-0.25);
    }
  }
});

test("turning keeps the centre in reach and opens the outside shoulder", () => {
  for (const turn of [-1, 1]) {
    const player = home();
    const hand = createRallyHand(player);
    const initial = hand.blade;
    stepRallyHand(hand, player, { block: true }, { ...input(), turn });
    for (let n = 0; n < 120; n++)
      stepRallyHand(hand, player, { block: true }, input());
    expect(hand.blade.position).toEqual(initial.position);
    expect(hand.blade.yaw * turn).toBeLessThan(-0.08);
    expect(Math.abs(hand.blade.roll - initial.roll)).toBeGreaterThan(0.25);
    expect(player.yaw).toBeCloseTo(-turn * Math.PI / 15, 4);
    const limit = turn > 0 ? 0.72 : -0.5;
    for (let n = 0; n < 25; n++)
      stepRallyHand(hand, player, { block: true }, input(100 * turn));
    expect((hand.blade.position.x - limit) * turn).toBeGreaterThan(0.08);
  }
});

test("a settled block clears the net from all depths and cannot rescue a clear miss", () => {
  for (const depth of [FOOTWORK.near, 1.87, FOOTWORK.far]) {
    for (const flip of [true, false]) {
      const hits = play({ depth, flip });
      expect(hits.slice(0, 3).map((hit) => hit.kind)).toEqual(["table", "paddle", "table"]);
      expect(hits.at(2)?.point.z).toBeLessThan(-0.2);
      expect(hits.at(2)?.point.z).toBeGreaterThan(-0.5);
      expect(play({ depth, flip, x: 200 }).some((hit) => hit.kind === "paddle")).toBe(false);
    }
  }
  expect(play({ block: false }).at(2)?.point.z).toBeGreaterThan(0);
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
    expect(hit).toEqual(play({ block: false, power, start: 171 }));
  }
});

test.each([false, true])("an early or late brush still curves with flip=%s", (flip: boolean) => {
  for (const dir of [-1, 1]) {
    for (const swipe of [105, 130, 168, 171, 174]) {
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
  const early = play({ dx: 16, held: true, swipe: 105 });
  expect(early).toEqual(play({ dx: 16, held: true, swipe: 165 }));
  const brushed = early.at(1);
  const driven = play({ dx: 16, power: 32 }).at(1);
  expect(brushed?.outgoing.angularVelocity.y).toBeGreaterThan(80);
  expect(Math.abs(driven?.outgoing.angularVelocity.y ?? Infinity)).toBeLessThan(10);
  expect(play({ dx: 16, held: true, power: 32, x: 200 }).some((hit) => hit.kind === "paddle")).toBe(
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
    const hand = createRallyHand(player);
    stepRallyHand(hand, player, { block: true }, input(14, 15, true), ball);
    stepRallyHand(hand, player, { block: true }, input(16, -1, true), ball);
    stepRallyHand(hand, player, { block: true }, input(0, -1, true), ball);
    expect(hand.swipe).toBeCloseTo(30 / 48);
    stepRallyHand(hand, player, { block: true }, stop, ball);
    expect(hand.swipe).toBe(0);
    expect(hand.aiming).toBeNull();
  }
});

test.each([-1, 1])("a running player can block and control depth on a wide feed to side %i", (
  side: number,
) => {
  for (const flip of [true, false]) {
    for (const walk of [138, 146, 153]) {
      const shot = { side, walk, flip };
      const block = play(shot);
      const hit = block.at(1);
      if (hit?.kind !== "paddle")
        throw new Error("Missing running block");
      expect(hit.rim).toBe(false);
      expect(hit.surfaceVelocity.x * side).toBeGreaterThan(0.6);
      expect(hit.surfaceVelocity.x * side).toBeLessThan(0.8);
      expect(block.at(2)?.kind).toBe("table");
      expect(block.at(2)?.point.z).toBeLessThan(-0.15);
      expect(play({ ...shot, power: 24 }).at(2)?.point.z).toBeLessThan(-0.35);
      expect(play({ ...shot, power: 52 }).at(2)?.point.z).toBeLessThan(-0.60);
    }
    expect(play({ side, flip, walk: 165 }).some((hit) => hit.kind === "paddle")).toBe(false);
  }
});
