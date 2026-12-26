import { createDuel, duelPose, SIMULATION_HZ, stepDuel, unpackInput } from "@table-tennis/game";
import { expect, test } from "vitest";

import { RemoteMotion } from "./remote";

test("a slower bounce holds the wind-up and a miss fades without a follow-through", () => {
  const game = createDuel("home");
  game.service.phase = "live";
  const motion = new RemoteMotion(game);
  const { position, velocity } = game.ball;
  const target = duelPose(game.away).blade.position;
  position.x = target.x;
  velocity.z = -4;
  for (let tick = 1; tick <= 20; tick++) {
    position.z = target.z + 1.4 + tick * velocity.z / SIMULATION_HZ;
    motion.update(tick, []);
  }
  const phase = motion.phase;
  expect(phase).toBeGreaterThan(0.3);
  const before = motion.swing;
  velocity.z = -1.7;
  motion.update(21, []);
  expect(motion.phase).toBe(phase);
  const weight = motion.swing;
  expect(weight).toBeGreaterThanOrEqual(before);
  motion.update(21, []);
  expect(motion.swing).toBe(weight);
  game.outcome = "Miss";
  for (let tick = 22; tick < 70; tick++)
    motion.update(tick, []);
  expect(motion.swing).toBeLessThan(0.001);
  expect(motion.phase).toBeLessThan(0.7);
});

function strokeWeight(push: number, step: number): number {
  const game = createDuel("home");
  game.service.phase = "live";
  game.ball.velocity.z = -4;
  const motion = new RemoteMotion(game);
  for (let tick = 1; tick <= 24; tick++) {
    const travel = step / SIMULATION_HZ;
    game.away.player.position.z -= travel;
    game.away.hand.blade.position.z -= travel + push / SIMULATION_HZ;
    game.ball.position.z = duelPose(game.away).blade.position.z + 0.96 - tick * 4 / SIMULATION_HZ;
    motion.update(tick, []);
  }
  return motion.swing;
}

test("a drive loads the torso more than a block or forward footwork alone", () => {
  const block = strokeWeight(0, 0);
  expect(strokeWeight(0, 2)).toBeCloseTo(block, 6);
  expect(strokeWeight(2.5, 0)).toBeGreaterThan(block + 0.2);
});

test("the free hand prepares the next serve without following the spent ball", () => {
  const game = createDuel("home");
  const motion = new RemoteMotion(game);
  game.outcome = "Miss";
  game.match.server = "bot";
  game.restartAt = 60;
  game.away.player.position.x = 0.36;
  const idle = unpackInput([0, 0, 0, 0, 1]);
  expect(motion.opening(0).feed).toBe(0);
  expect(motion.opening(38).feed).toBeCloseTo(0.5, 1);
  for (let i = 0; i < game.restartAt; i++) {
    const hits = stepDuel(game, { home: idle, away: idle });
    motion.update(game.age, hits);
  }
  const palm = motion.toss.clone();
  expect(palm.x).toBeCloseTo(-0.36);
  expect(motion.opening(game.age).feed).toBe(1);
  const hits = stepDuel(game, { home: idle, away: idle });
  motion.update(game.age, hits);
  expect(game.service.seat).toBe("away:1");
  expect(motion.toss.distanceTo(palm)).toBeLessThan(0.001);
});
