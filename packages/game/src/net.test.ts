import { expect, test } from "vitest";

import { BALL, stepCourtFlight, TABLE, type BallState } from "./index";

const top = TABLE.height + TABLE.netHeight;
const post = TABLE.width / 2 + TABLE.netOverhang - TABLE.postRadius;

function approach(y: number, x = 0, sign = 1): BallState {
  return {
    position: { x, y, z: sign * 0.05 },
    velocity: { x: 0, y: 0, z: -sign * 18 },
    angularVelocity: { x: 0, y: 0, z: 0 },
  };
}

test("a fast ball rebounds softly from either net face and keeps the remaining time", () => {
  for (const sign of [-1, 1]) {
    const ball = approach(top - 0.05, 0, sign);
    const hits = stepCourtFlight(ball, "gravity");
    expect(hits).toHaveLength(1);
    const hit = hits.at(0);
    expect(hit?.kind).toBe("net");
    expect(hit?.time).toBeCloseTo((0.05 - BALL.radius) / 18, 9);
    expect(hit?.incoming.position.z).toBeCloseTo(sign * BALL.radius, 10);
    expect(ball.velocity.z).toBeCloseTo(sign * 18 * 0.12, 10);
    expect(ball.position.z * sign).toBeGreaterThan(BALL.radius);
    expect(stepCourtFlight(ball, "gravity")).toEqual([]);
  }
});

test("a grazing shot can clip the top cord entirely between samples and carry on", () => {
  const ball = approach(top + 0.018);
  const hits = stepCourtFlight(ball, "gravity");
  expect(hits).toHaveLength(1);
  const hit = hits.at(0);
  expect(hit?.kind).toBe("cord");
  expect(hit?.point.y).toBeCloseTo(top, 12);
  expect(ball.velocity.y).toBeGreaterThan(0);
  expect(ball.velocity.z).toBeLessThan(0);
  expect(ball.position.z).toBeLessThan(0);
  const clear = approach(top + BALL.radius + 0.0001);
  expect(stepCourtFlight(clear, "gravity")).toEqual([]);
});

test("the net has a bottom, two posts and room to go around them", () => {
  for (const sign of [-1, 1]) {
    const pole = approach(top - 0.04, sign * post);
    expect(stepCourtFlight(pole, "gravity")[0]?.kind).toBe("post");
    const around = approach(top - 0.04, sign * (post + TABLE.postRadius + BALL.radius + 0.001));
    expect(stepCourtFlight(around, "gravity")).toEqual([]);
  }
  expect(stepCourtFlight(approach(TABLE.height - 0.06, 0.84), "gravity")).toEqual([]);
});

test("a downward drop on the cord rebounds vertically", () => {
  const ball = approach(top + 0.04);
  ball.position.z = 0;
  ball.velocity.y = -4;
  ball.velocity.z = 0;
  expect(stepCourtFlight(ball, "gravity")[0]?.kind).toBe("cord");
  expect(ball.velocity.y).toBeGreaterThan(0);
  expect(ball.velocity.z).toBe(0);
});

test("the net and table can both be hit in a single tick, in chronological order", () => {
  const ball = approach(TABLE.height + BALL.radius + 0.02);
  ball.velocity.y = -6;
  const hits = stepCourtFlight(ball, "gravity");
  expect(hits.map((hit) => hit.kind)).toEqual(["net", "table"]);
  expect(hits.at(0)?.time ?? 1).toBeLessThan(hits.at(1)?.time ?? 0);
  expect(ball.position.y).toBeGreaterThan(TABLE.height + BALL.radius);
  expect(ball.position.z).toBeGreaterThan(BALL.radius);
});
