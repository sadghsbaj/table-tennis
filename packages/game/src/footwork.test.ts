import { expect, test } from "vitest";

import {
  createGameState,
  createPaddle,
  FOOTWORK,
  placePaddle,
  stepFootwork,
  type PlayerState,
} from "./index";

function player(team: "home" | "away" = "home"): PlayerState {
  const seat = createGameState("singles")[team][0];
  if (!seat)
    throw new Error("Missing player");
  return seat;
}

function move(seat: PlayerState, ticks: number, right = 0, forward = 0): void {
  for (let tick = 0; tick < ticks; tick++)
    stepFootwork(seat, { right, forward });
}

test("a 50 ms tap starts immediately and settles within a blade radius", () => {
  const seat = player();
  move(seat, 1, 1);
  const first = seat.velocity.x;
  expect(first).toBeGreaterThan(0);
  move(seat, 5, 1);
  const peak = seat.velocity.x;
  expect(peak).toBeGreaterThan(first);
  expect(peak).toBeLessThan(FOOTWORK.sideSpeed);
  move(seat, 1);
  expect(seat.velocity.x).toBeGreaterThan(0);
  expect(seat.velocity.x).toBeLessThan(peak);
  move(seat, 24);
  expect(seat.velocity.x).toBe(0);
  expect(seat.position.x).toBeCloseTo(0.07, 2);
});

test("at speed, releasing brakes within 4 cm and reversing costs less than 5 mm", () => {
  const seat = player();
  move(seat, 24, 1);
  expect(seat.velocity.x).toBeGreaterThan(1.75);
  const x = seat.position.x;
  const reverse = structuredClone(seat);
  move(seat, 30);
  expect(seat.position.x - x).toBeLessThan(0.04);
  expect(seat.velocity.x).toBe(0);
  move(reverse, 1, -1);
  expect(reverse.position.x - x).toBeLessThan(0.005);
  move(reverse, 1, -1);
  expect(reverse.velocity.x).toBeLessThan(0);
});

test("diagonal steps split speed between the axes and mirror at the away end", () => {
  const home = player();
  const away = player("away");
  const straight = player();
  move(home, 20, 1, 1);
  move(away, 20, 1, 1);
  move(straight, 20, 1);
  const lateral = home.velocity.x / FOOTWORK.sideSpeed;
  const depth = -home.velocity.z / FOOTWORK.depthSpeed;
  expect(lateral).toBeCloseTo(depth, 8);
  expect(Math.hypot(lateral, depth)).toBeCloseTo(straight.velocity.x / FOOTWORK.sideSpeed, 8);
  expect(home.position.x).toBeCloseTo(-away.position.x);
  expect(home.position.z).toBeLessThan(straight.position.z);
  expect(home.position.z).toBeCloseTo(-away.position.z);
  expect(home.position.y).toBe(0);
});

test("the player eases into a limit, can slide along it and step straight back out", () => {
  const seat = player();
  move(seat, 67, 1);
  expect(seat.position.x).toBeLessThan(FOOTWORK.halfWidth);
  expect(seat.velocity.x).toBeLessThan(FOOTWORK.sideSpeed * 0.8);
  move(seat, 80, 1);
  expect(seat.position.x).toBe(FOOTWORK.halfWidth);
  move(seat, 120, 1, 1);
  expect(seat.position).toEqual({ x: FOOTWORK.halfWidth, y: 0, z: FOOTWORK.near });
  expect(seat.velocity.x).toBe(0);
  expect(seat.velocity.z).toBe(0);
  move(seat, 1, -1, -1);
  expect(seat.velocity.x).toBeLessThan(0);
  expect(seat.velocity.z).toBeGreaterThan(0);
  move(seat, 240, -1, -1);
  expect(seat.position).toEqual({ x: -FOOTWORK.halfWidth, y: 0, z: FOOTWORK.far });
});

test("loss of input stops both axes without carrying momentum into recapture", () => {
  const seat = player();
  move(seat, 12, 1, -1);
  const position = { ...seat.position };
  stepFootwork(seat, undefined);
  expect(seat.velocity).toEqual({ x: 0, y: 0, z: 0 });
  move(seat, 30);
  expect(seat.position).toEqual(position);
});

test("both ends turn inward gradually and carry the same local reach around the feet", () => {
  const home = player();
  const away = player("away");
  move(home, 6, 1);
  expect(home.yaw).toBe(0);
  move(home, 24, 1);
  expect(home.yaw).toBeGreaterThan(0);
  expect(home.yaw).toBeLessThan(0.1);
  move(home, 150, 1);
  move(away, 180, 1);
  expect(home.yaw).toBeCloseTo(0.26, 2);
  expect(away.yaw).toBeCloseTo(Math.PI + home.yaw, 8);
  const pose = createPaddle().pose;
  const a = placePaddle(pose, home.position, home.yaw);
  const b = placePaddle(pose, away.position, away.yaw);
  expect(a.position.x).toBeCloseTo(-b.position.x, 8);
  expect(a.position.z).toBeCloseTo(-b.position.z, 8);
  expect(a.pitch).toBe(-b.pitch);
});

test("the shoulders follow a wide reach without steering a central stroke", () => {
  const seat = player();
  const still = { right: 0, forward: 0 };
  for (let tick = 0; tick < 120; tick++)
    stepFootwork(seat, still, 0.7);
  expect(seat.yaw).toBeCloseTo(-0.072, 3);
  stepFootwork(seat, still, -0.5);
  expect(seat.yaw).toBeLessThan(0);
  move(seat, 120);
  expect(seat.yaw).toBe(0);
});
