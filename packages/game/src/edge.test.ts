import { expect, test } from "vitest";

import { BALL, missedTable, stepCourtFlight, TABLE, type BallState } from "./index";

const x = TABLE.width / 2;
const z = TABLE.length / 2;

function drop(x: number, z: number): BallState {
  return {
    position: { x, y: TABLE.height + 0.045, z },
    velocity: { x: 0, y: -8, z: 0 },
    angularVelocity: { x: 0, y: 0, z: 0 },
  };
}

test("all four upper edges can deflect a ball whose centre is outside the lines", () => {
  for (const sign of [-1, 1]) {
    const wide = drop(sign * (x + 0.012), 0.45);
    const long = drop(0, sign * (z + 0.012));
    for (const ball of [wide, long]) {
      const hit = stepCourtFlight(ball, "gravity").at(0);
      expect(hit?.kind).toBe("edge");
      expect(hit?.normal.y).toBeCloseTo(0.8, 8);
      expect(hit?.incoming.position.y).toBeCloseTo(TABLE.height + 0.016, 10);
      expect(hit?.point.y).toBe(TABLE.height);
      expect(ball.velocity.y).toBeGreaterThan(0);
    }
    expect(wide.velocity.x * sign).toBeGreaterThan(0);
    expect(long.velocity.z * sign).toBeGreaterThan(0);
  }
});

test("distance to a corner includes both horizontal offsets", () => {
  const corner = drop(x + 0.01, z + 0.01);
  const hit = stepCourtFlight(corner, "gravity").at(0);
  expect(hit?.kind).toBe("edge");
  expect(hit?.point).toEqual({ x, y: TABLE.height, z });
  expect(corner.velocity.x).toBeCloseTo(corner.velocity.z, 10);
  const miss = drop(x + 0.015, z + 0.015);
  expect(stepCourtFlight(miss, "gravity")).toEqual([]);
});

test("a fast diagonal crosses a corner between two clear endpoints", () => {
  const ball = drop(x + 0.065, z - 0.055);
  ball.position.y = TABLE.height + 0.01;
  ball.velocity = { x: -15, y: 0, z: 15 };
  expect(stepCourtFlight(ball, "gravity").at(0)?.kind).toBe("edge");
});

test("a vertical side hit below the playing surface is distinct from an edge", () => {
  const ball = drop(x + 0.04, 0.2);
  ball.position.y = TABLE.height - 0.01;
  ball.velocity = { x: -7, y: -1, z: 0 };
  const hit = stepCourtFlight(ball, "gravity").at(0);
  expect(hit?.kind).toBe("side");
  expect(hit?.normal).toEqual({ x: 1, y: 0, z: 0 });
  expect(ball.velocity.x).toBeGreaterThan(0);
  expect(ball.velocity.y).toBeLessThan(0);
});

test("a miss is only confirmed after the whole ball has passed below the deck", () => {
  const wide = drop(x + BALL.radius + 0.0001, -0.5);
  const long = drop(0, -z - BALL.radius - 0.0001);
  for (const ball of [wide, long]) {
    expect(stepCourtFlight(ball).length).toBe(0);
    expect(missedTable(ball.position)).toBeUndefined();
    expect(stepCourtFlight(ball).length).toBe(0);
  }
  expect(missedTable(wide.position)).toBe("wide");
  expect(missedTable(long.position)).toBe("long");
});
