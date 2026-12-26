import { expect, test } from "vitest";

import { createDuel, stepDuel, type SeatInput } from "./duel";
import { unpackInput } from "./duel-wire";
import type { CourtContact } from "./bounce";

const idle = unpackInput([0, 0, 0, 0, 1]);

function serve(tick: number, direction: number): SeatInput {
  const swing = tick >= 31 && tick < 39;
  const primary = tick === 5 ? 24 : tick === 6 ? 32 : 0;
  return unpackInput([0, 0, swing ? -direction * 8 : 0, swing ? 44 : 0, 1 + primary]);
}

function reach(tick: number, direction: number, sweep: number): SeatInput {
  const step = tick >= 0 && tick < 16 ? direction : 0;
  const mouse = tick >= 9 && tick < 20 ? direction * sweep : 0;
  return unpackInput([step, 0, mouse, 0, 1]);
}

// Use only wire inputs. A sprint and a late mouse sweep put the hand
// in line about 80 ms after the second bounce of this deep serve.
test.each(["home", "away"] as const)("a running %s receiver sets the height before the bounce", (
  side,
) => {
  const server = side === "home" ? "away" : "home";
  for (const direction of [-1, 1]) {
    const game = createDuel(server);
    const { paddle } = game[side].hand;
    const contacts: CourtContact[] = [];
    let height = 0;
    let drift = 0;
    for (let tick = 0; tick < 300 && !game.outcome && !game.returns; tick++) {
      const input = { home: idle, away: idle };
      input[server] = serve(tick, direction);
      input[side] = reach(tick - 136, direction, 26);
      const reading = game.service.phase === "second";
      const hits = stepDuel(game, input);
      contacts.push(...hits);
      if (reading) {
        height = paddle.assist.y;
        drift = Math.max(drift, Math.abs(paddle.assist.x));
      }
      if (hits.some((hit) => hit.kind === "paddle" && hit.seat === game[side].id))
        expect(paddle.turn).toBe(0);
    }
    expect(drift).toBe(0);
    expect(height).toBeLessThan(-0.08);
    expect(contacts.map((hit) => hit.kind)).toEqual([
      "paddle",
      "table",
      "table",
      "paddle",
      "table",
    ]);
    expect(contacts[3]).toMatchObject({ seat: game[side].id, rim: false });
    expect(game.returns).toBe(1);
  }
});

test("the receiving guard respects manual flips and leaves a missed lane open", () => {
  const game = createDuel("away");
  for (let tick = 0; tick < 300 && !game.outcome; tick++) {
    const home = unpackInput([0, 0, 0, 0, tick === 144 ? 7 : 3]);
    stepDuel(game, { home, away: serve(tick, 1) });
  }
  expect(game.home.hand.paddle.turn).toBe(1);
  expect(game.returns).toBe(0);
  expect(game.outcome).toBe("Miss");
});

test.each([-1, 1])("a fast angled drive needs the right step (%i)", (direction) => {
  for (const step of [direction, 0, -direction]) {
    const game = createDuel("away");
    game.age = 300;
    game.service.phase = "live";
    game.ball = {
      position: { x: 0, y: 1.04, z: -1.38 },
      velocity: { x: direction * 1.87, y: 1.5, z: 8.5 },
      angularVelocity: { x: 110, y: 0, z: 0 },
    };
    const contacts: CourtContact[] = [];
    for (let tick = 0; tick < 200 && !game.outcome && !game.returns; tick++)
      contacts.push(...stepDuel(game, { home: reach(tick - 27, step, 30), away: idle }));
    const hit = contacts.find((contact) => contact.kind === "paddle");
    if (step === direction) {
      expect(hit).toMatchObject({ seat: "home:1", rim: false });
      expect(game.returns).toBe(1);
    } else {
      expect(hit).toBeUndefined();
      expect(game.returns).toBe(0);
    }
  }
});

function fallingReturn(push: number): number | undefined {
  const game = createDuel("away");
  game.age = 300;
  game.service.phase = "live";
  game.phase = "open";
  game.ball = {
    position: { x: 0, y: 1.08, z: 0.86 },
    velocity: { x: 0, y: 0.75, z: 2.25 },
    angularVelocity: { x: 55, y: 0, z: 0 },
  };
  for (let tick = 0; tick < 180 && !game.outcome; tick++) {
    const forward = game.ball.position.z >= 1.35 ? push : 0;
    const home = unpackInput([0, 0, 0, forward, 3]);
    const hits = stepDuel(game, { home, away: idle });
    const landing = hits.find((hit) => hit.kind === "table" && hit.point.z < 0);
    if (landing)
      return -landing.point.z;
  }
  expect(game.outcome).toBe("Too short");
}

test("a falling ball needs a push and still rewards control of depth", () => {
  expect(fallingReturn(0)).toBeUndefined();
  const short = fallingReturn(16);
  expect(short).toBeGreaterThan(0);
  expect(short).toBeLessThan(0.6);
  expect(fallingReturn(32)).toBeGreaterThan(0.75);
});

test.each([-1, 1])("a deliberate brush still steers and spins a drive (%i)", (direction) => {
  const game = createDuel("away");
  game.age = 300;
  game.service.phase = "live";
  game.ball = {
    position: { x: 0, y: 1.04, z: -1.38 },
    velocity: { x: 0, y: 2.2, z: 5.25 },
    angularVelocity: { x: 210, y: 0, z: 0 },
  };
  const contacts: CourtContact[] = [];
  for (let tick = 0; tick < 200 && !game.outcome && !game.returns; tick++) {
    const side = tick >= 77 && tick < 82 ? direction * 18 : 0;
    const push = tick >= 77 && tick < 85 ? 45 : 0;
    const home = unpackInput([0, 0, side, push, 3]);
    contacts.push(...stepDuel(game, { home, away: idle }));
  }
  const spin = contacts.find((hit) => hit.kind === "paddle")?.outgoing.angularVelocity.y;
  const width = contacts.find((hit) => hit.kind === "table" && hit.point.z < 0)?.point.x;
  expect((spin ?? 0) * direction).toBeGreaterThan(50);
  expect((width ?? 0) * direction).toBeGreaterThan(0.4);
  expect(game.returns).toBe(1);
});
