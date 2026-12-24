import { expect, test } from "vitest";

import { BALL, createBallPreview, createGameState, SIMULATION_HZ, TABLE } from "./index";

test("the ball starts at rest on the home half, clear of the net", () => {
  const state = createGameState("singles");
  expect(state.tick).toBe(0);
  expect(state.ball.position).toEqual({ x: 0, y: 0.78, z: 0.685 });
  expect(state.ball.position.y - BALL.radius).toBeCloseTo(TABLE.height);
  expect(state.ball.velocity).toEqual({ x: 0, y: 0, z: 0 });
  expect(state.ball.angularVelocity).toEqual({ x: 0, y: 0, z: 0 });
  expect(TABLE.height + TABLE.netHeight).toBeCloseTo(0.9125);
  expect(BALL.mass).toBe(0.0027);
});

test("players face each other half a metre behind the end lines", () => {
  const state = createGameState("singles");
  const velocity = { x: 0, y: 0, z: 0 };
  expect(state.home).toEqual([
    { controller: "player", position: { x: 0, y: 0, z: 1.87 }, velocity, stance: 0, yaw: 0 },
  ]);
  expect(state.away).toEqual([
    { controller: "bot", position: { x: 0, y: 0, z: -1.87 }, velocity, stance: 0, yaw: Math.PI },
  ]);
});

test("doubles mirrors both pairs and puts the local player on the left", () => {
  const state = createGameState("doubles");
  const lane = TABLE.width / 4;
  expect(state.home.map((player) => player.position.x)).toEqual([-lane, lane]);
  expect(state.away.map((player) => player.position.x)).toEqual([lane, -lane]);
  expect(state.home.map((player) => player.controller)).toEqual(["player", "bot"]);
  expect(state.away.every((player) => player.controller === "bot")).toBe(true);
});

test("a game is plain data with independent positions for every new instance", () => {
  const first = createGameState("doubles");
  const second = createGameState("doubles");
  const snapshot = JSON.parse(JSON.stringify(first));
  first.ball.velocity.z = -4;
  first.ball.angularVelocity.x = -100;
  first.ball.position.y += 1;
  for (const player of first.home) {
    player.position.x = 0;
    player.velocity.x = 1;
  }
  expect(second).toEqual(snapshot);
});

test("preview reverses at the sidelines without changing height or drifting", () => {
  const preview = createBallPreview("doubles");
  const { position, velocity } = preview.state.ball;
  for (let second = 1; second <= 401; second++) {
    for (let tick = 0; tick < SIMULATION_HZ; tick++)
      preview.step();
    if (second === 1) {
      expect(position.x).toBe(TABLE.width / 2);
      expect(velocity.x).toBe(-0.7625);
    }
    if (second === 3) {
      expect(position.x).toBe(-TABLE.width / 2);
      expect(velocity.x).toBe(0.7625);
    }
  }
  expect(position).toEqual({ x: 0.7625, y: 0.78, z: 0.685 });
  expect(preview.state.tick).toBe(401 * SIMULATION_HZ);
});
