import { expect, test } from "vitest";

import { BALL, netContactFraction, TABLE } from "./index";

const top = TABLE.height + TABLE.netHeight;

test("the ball stops one radius before the net from either end", () => {
  for (const sign of [-1, 1]) {
    const start = { x: 0.1, y: top - 0.05, z: sign * 0.11 };
    const end = { x: 0.2, y: top - 0.07, z: -sign * 0.09 };
    expect(netContactFraction(start, end)).toBeCloseTo((0.11 - BALL.radius) / 0.2, 12);
    expect(netContactFraction(start, { ...start, z: 2 * start.z })).toBeUndefined();
  }
});

test("a grazing shot can hit the top cord entirely between samples", () => {
  const start = { x: 0, y: top + 0.012, z: 0.04 };
  expect(netContactFraction(start, { ...start, z: -0.04 })).toBeCloseTo(0.3, 12);
  const above = { ...start, y: top + BALL.radius + 0.0001 };
  expect(netContactFraction(above, { ...above, z: -0.04 })).toBeUndefined();
  const drop = { x: 0, y: top + 0.04, z: 0 };
  expect(netContactFraction(drop, { ...drop, y: top })).toBeCloseTo(0.5, 12);
});
