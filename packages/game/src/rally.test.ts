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

test.each([-1, 1])("turning towards %i preserves central shots on both faces", (turn: number) => {
  for (const flip of [true, false]) {
    for (const stroke of [{ power: 0 }, { power: 32 }, { power: 32, dx: 12, swipe: 171 }]) {
      const square = play({ ...stroke, flip });
      expect(square.at(1)?.kind).toBe("paddle");
      expect(play({ ...stroke, turn, flip })).toEqual(square);
    }
  }
});

test("turning keeps the centre in reach and opens the outside shoulder", () => {
  for (const turn of [-1, 1]) {
    const player = home();
    const hand = createRallyHand(player);
    const initial = hand.blade;
    for (let n = 0; n < 120; n++) {
      stepRallyHand(hand, player, { block: true }, { ...input(), turn: n === 0 ? turn : 0 });
      expect(hand.blade).toEqual(initial);
    }
    expect(player.stance).toBe(turn);
    expect(player.yaw).toBeCloseTo(-turn * Math.PI / 15, 4);
    expect(createRallyHand(player).blade).toEqual(initial);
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

test("a late sideways reach from outside the lane still blocks near the middle", () => {
  for (const direction of [-1, 1]) {
    const landing = play({ x: -130 * direction, dx: 20 * direction, swipe: 168 }).at(2);
    if (landing?.kind !== "table")
      throw new Error("Missing return after late reach");
    expect(landing.point.z).toBeLessThan(0);
    expect(Math.abs(landing.point.x)).toBeLessThan(0.25);
  }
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

test("drawing the hand back gradually takes speed off the block", () => {
  let previous = 0.9;
  for (let pull = 48; pull <= 96; pull++) {
    const hit = play({ pull }).at(1);
    if (hit?.kind !== "paddle")
      throw new Error("Missing soft block");
    const speed = -hit.surfaceVelocity.z;
    expect(speed).toBeLessThanOrEqual(previous + 1e-6);
    expect(previous - speed).toBeLessThan(0.03);
    previous = speed;
  }
  expect(previous).toBeCloseTo(0, 5);
});

test.each([false, true])("a diagonal stroke brushes either way with flip=%s", (flip: boolean) => {
  for (const dir of [-1, 1]) {
    const stroke = { flip, dx: 16 * dir, swipe: 171, power: 32 };
    const hits = play(stroke);
    const strike = hits.at(1);
    const landing = hits.at(2);
    if (strike?.kind !== "paddle" || landing?.kind !== "table")
      throw new Error("Missing brush return");
    const { position, velocity } = strike.outgoing;
    const straight = position.x + velocity.x * (landing.point.z - position.z) / velocity.z;
    expect(landing.point.z).toBeLessThan(0);
    expect(dir * landing.point.x).toBeGreaterThan(0.2);
    expect(dir * (straight - landing.point.x)).toBeGreaterThan(0.04);
    expect(play({ ...stroke, held: true })).toEqual(hits);
  }
});

test("pressing, holding and releasing the mouse never takes over either axis", () => {
  const player = home();
  const free = createRallyHand(player);
  const held = createRallyHand(player);
  for (let tick = 0; tick < 120; tick++) {
    const sample = input(tick < 60 ? 6 : -8, tick < 40 ? -2 : 3);
    const pose = stepRallyHand(free, player, { block: true }, sample);
    sample.primary = { held: tick < 80, pressed: tick === 0, released: tick === 80 };
    expect(stepRallyHand(held, player, { block: true }, sample)).toEqual(pose);
  }
  expect(held.blade.position.x).toBeLessThan(0);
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
