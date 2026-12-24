import { expect, test } from "vitest";

import {
  BALL,
  BLADE,
  SIMULATION_HZ,
  stepCourtFlight,
  TABLE,
  type BallState,
  type CourtContact,
  type PaddlePose,
  type PaddleSweep,
} from "./index";

const dt = 1 / SIMULATION_HZ;
const face = BLADE.thickness / 2 + BLADE.rubberThickness;
const touch = face + BALL.radius;
const centre = { x: 0, y: 1.1, z: 1.6 };
type Hit = Extract<CourtContact, { kind: "paddle" }>;

function blade(forward = 0, right = 0): PaddleSweep {
  const from = { position: centre, roll: 0, yaw: 0, pitch: 0 };
  const position = { ...centre, x: right * dt, z: centre.z - forward * dt };
  return { from, to: { ...from, position } };
}

function feed(speed = 2, gap = 0, x = 0): BallState {
  return {
    position: { ...centre, x, z: centre.z - touch - gap },
    velocity: { x: 0, y: 0, z: speed },
    angularVelocity: { x: 0, y: 0, z: 0 },
  };
}

function strike(ball: BallState, sweep = blade()): Hit {
  const hits = stepCourtFlight(ball, "gravity", sweep);
  expect(hits).toHaveLength(1);
  const first = hits.at(0);
  if (first?.kind !== "paddle")
    throw new Error("Missing paddle contact");
  return first;
}

test("a centred block, a push and a retreat obey restitution in the blade frame", () => {
  for (const forward of [-1, 0, 2, 6]) {
    const { time, incoming, outgoing, point } = strike(feed(), blade(forward));
    const relative = 2 + forward;
    const restitution = 0.86 - 0.012 * relative;
    expect(time).toBe(0);
    expect(point.z).toBeCloseTo(centre.z - face, 10);
    expect(incoming.velocity.z).toBe(2);
    expect(outgoing.velocity.z).toBeCloseTo(-forward - restitution * relative, 10);
    expect(outgoing.angularVelocity).toEqual({ x: 0, y: 0, z: 0 });
  }
});

test("both faces return the ball and pitch and yaw steer the rebound continuously", () => {
  function tilted(pitch: number, yaw: number): Hit {
    const pose: PaddlePose = { position: centre, roll: 0, pitch, yaw };
    const ball = feed();
    ball.position.x = -touch * Math.sin(yaw);
    ball.position.y += touch * Math.sin(pitch) * Math.cos(yaw);
    ball.position.z = centre.z - touch * Math.cos(pitch) * Math.cos(yaw);
    return strike(ball, { from: pose, to: pose });
  }
  const reverse = blade();
  reverse.from.yaw = Math.PI;
  reverse.to.yaw = Math.PI;
  expect(strike(feed(), reverse).outgoing.velocity.z).toBeCloseTo(-1.672, 10);
  const open = tilted(0.25, 0).outgoing.velocity;
  const closed = tilted(-0.25, 0).outgoing.velocity;
  expect(open.y).toBeGreaterThan(0.5);
  expect(open.y).toBeCloseTo(-closed.y, 10);
  expect(open.z).toBeCloseTo(closed.z, 10);
  expect(tilted(0, -0.25).outgoing.velocity.x).toBeCloseTo(open.y, 10);
  expect(tilted(0, 0.25).outgoing.velocity.x).toBeCloseTo(closed.y, 10);
});

test("incoming spin, a brushing stroke and sliding friction exchange momentum", () => {
  const topspin = feed();
  topspin.angularVelocity.x = 100;
  const lifted = strike(topspin).outgoing;
  expect(lifted.velocity.y).toBeCloseTo(0.976, 9);
  expect(lifted.angularVelocity.x).toBeCloseTo(26.8, 9);
  const backspin = feed();
  backspin.angularVelocity.x = -100;
  expect(strike(backspin).outgoing.velocity.y).toBeCloseTo(-0.976, 9);
  const brushed = strike(feed(), blade(0, 1)).outgoing;
  expect(brushed.velocity.x).toBeCloseTo(0.488, 9);
  expect(brushed.angularVelocity.y).toBeCloseTo(36.6, 9);
  const sliding = feed(0.25);
  sliding.velocity.x = 20;
  const { incoming, outgoing } = strike(sliding);
  const normalChange = incoming.velocity.z - outgoing.velocity.z;
  expect(incoming.velocity.x - outgoing.velocity.x).toBeCloseTo(0.8 * normalChange, 9);
});

test("an off-centre hit loses speed symmetrically without a random direction change", () => {
  const middle = strike(feed());
  const half = strike(feed(2, 0, BLADE.rubberRadius / 2));
  const outer = strike(feed(2, 0, -BLADE.rubberRadius * 0.9));
  expect(half.offset).toBeCloseTo(0.5, 9);
  expect(outer.rim).toBe(false);
  expect(half.outgoing.velocity.z).toBeGreaterThan(middle.outgoing.velocity.z);
  expect(outer.outgoing.velocity.z).toBeGreaterThan(half.outgoing.velocity.z);
  expect(strike(feed(2, 0, BLADE.rubberRadius * 0.9)).outgoing.velocity).toEqual(
    outer.outgoing.velocity,
  );
});

test("a fast ball and blade collide even with both ends of the tick clear", () => {
  const ball = feed(14, 0.07);
  const hit = strike(ball, blade(6));
  const time = 0.07 / 20;
  expect(hit.time).toBeCloseTo(time, 10);
  expect(hit.point.z).toBeCloseTo(centre.z - face - time * 6, 9);
  expect(hit.outgoing.velocity.z).toBeCloseTo(-19.6, 5);
  expect(ball.position.z).toBeCloseTo(hit.point.z - BALL.radius - 19.6 * (dt - time), 7);
  expect(stepCourtFlight(ball, "gravity", blade())).toEqual([]);
});

test("a turning blade can hit with its outer half while its centre is still", () => {
  const sweep = blade();
  sweep.from.yaw = -0.12;
  sweep.to.yaw = 0.12;
  const ball = feed(0, 0, 0.05);
  const hit = strike(ball, sweep);
  expect(hit.time).toBeCloseTo(dt / 2, 10);
  expect(hit.surfaceVelocity.z).toBeCloseTo(-0.05 * 0.24 / dt, 8);
  expect(hit.surfaceVelocity.x).toBeCloseTo(-face * 0.24 / dt, 8);
  expect(hit.outgoing.velocity.z).toBeLessThan(-2);
});

test("a few millimetres past the rubber keep the shot straight on either face", () => {
  for (const sign of [-1, 1]) {
    const sweep = blade(2);
    sweep.from.yaw = sweep.to.yaw = sign === 1 ? 0 : -Math.PI;
    const x = sign * (BLADE.rubberRadius + 0.008);
    const hit = strike(feed(4, 0, x), sweep);
    expect(hit.rim).toBe(true);
    expect(hit.normal.x).toBeCloseTo(sign * 0.4, 6);
    expect(hit.point.x).toBeCloseTo(sign * BLADE.rubberRadius, 6);
    expect(hit.outgoing.velocity.x).toBeCloseTo(0, 7);
    expect(hit.outgoing.velocity.z).toBeCloseTo(-5.708, 3);
  }
});

test("the side kick builds progressively towards the outer rim", () => {
  function kick(mm: number): number {
    return strike(feed(4, 0, BLADE.rubberRadius + mm / 1000), blade(2)).outgoing.velocity.x;
  }
  expect(kick(9)).toBeCloseTo(0, 5);
  expect(kick(11)).toBeGreaterThan(0);
  expect(kick(11)).toBeLessThan(kick(13));
  expect(kick(13)).toBeLessThan(kick(15));
  expect(kick(15)).toBeGreaterThan(2);
});

test("the finite wooden rim can graze, just miss or rotate into the path", () => {
  const limit = BLADE.radius + BALL.radius;
  const graze = strike(feed(20, 0.05, limit - 0.00001));
  expect(graze.rim).toBe(true);
  expect(graze.normal.x).toBeGreaterThan(0.99);
  expect(graze.outgoing.velocity.x).toBeGreaterThan(0);
  const outside = limit + 0.00001;
  expect(stepCourtFlight(feed(20, 0.05, outside), "gravity", blade())).toEqual([]);
  const rotated = blade();
  rotated.from.roll = Math.PI / 2;
  rotated.to.roll = Math.PI / 2;
  expect(strike(feed(20, 0.05, outside), rotated).rim).toBe(true);
  const grip = feed(20, 0.05);
  grip.position.y -= 0.13;
  expect(stepCourtFlight(grip, "gravity", blade())).toEqual([]);
});

test("a shallow graze between samples separates from a near miss by two micrometres", () => {
  function skim(clearance: number): BallState {
    const time = dt / 2;
    const ball = feed(0);
    ball.position.x = -20 * time;
    ball.position.z = centre.z;
    ball.position.y += BLADE.radius * BLADE.stretch + BALL.radius + clearance - 4.905 * time ** 2;
    ball.velocity.x = 20;
    ball.velocity.y = 9.81 * time;
    return ball;
  }
  const graze = strike(skim(-1e-6));
  expect(graze.normal.y).toBeGreaterThan(0.999);
  expect(graze.time).toBeLessThan(dt / 2);
  expect(stepCourtFlight(skim(1e-6), "gravity", blade())).toEqual([]);
});

test("separating, comoving and already embedded balls receive no free impulse", () => {
  expect(stepCourtFlight(feed(-2), "gravity", blade())).toEqual([]);
  expect(stepCourtFlight(feed(), "gravity", blade(-2))).toEqual([]);
  expect(stepCourtFlight(feed(), "gravity", blade(-4))).toEqual([]);
  expect(stepCourtFlight(feed(2, -0.01), "gravity", blade())).toEqual([]);
});

test(
  "a table bounce splits the paddle sweep at the correct absolute time and vice versa",
  () => {
    function contacts(gap: number): CourtContact[] {
      const sweep = blade(2);
      const position = { x: 0, y: TABLE.height + 0.06, z: 0.6 };
      sweep.from.position = position;
      sweep.to.position = { ...position, z: position.z - 2 * dt };
      const ball = feed(6);
      ball.position.z = position.z - touch - gap;
      ball.position.y = TABLE.height + BALL.radius + 0.004;
      ball.velocity.y = -2;
      return stepCourtFlight(ball, "gravity", sweep);
    }
    const after = contacts(0.04);
    expect(after.map((hit) => hit.kind)).toEqual(["table", "paddle"]);
    const hit = after.at(1);
    if (!hit)
      throw new Error("Missing second contact");
    expect(hit.point.z).toBeCloseTo(0.6 - face - 2 * hit.time, 9);
    const before = contacts(0.002);
    expect(before.map((event) => event.kind)).toEqual(["paddle", "table"]);
    expect(before.at(0)?.time).toBeCloseTo(0.002 / 8, 9);
    expect(before.at(1)?.time).toBeGreaterThan(0.002 / 8);
  },
);

test("no energy is created in the moving contact frame across speed, spin and offset", () => {
  function energy(ball: BallState, surface: Hit["surfaceVelocity"]): number {
    const { velocity: v, angularVelocity: w } = ball;
    const speed = Math.hypot(v.x - surface.x, v.y - surface.y, v.z - surface.z);
    const turn = BALL.radius * Math.hypot(w.x, w.y, w.z);
    return 0.5 * BALL.mass * (speed ** 2 + 2 / 3 * turn ** 2);
  }

  for (const mm of [4, 9, 12, 14, 17, 19]) {
    for (const spin of [-500, 0, 500]) {
      const ball = feed(4, 0, BLADE.rubberRadius + mm / 1000);
      ball.angularVelocity.y = spin;
      const hit = strike(ball, blade(2));
      const { outgoing, incoming, normal, surfaceVelocity } = hit;
      expect(energy(outgoing, surfaceVelocity)).toBeLessThan(energy(incoming, surfaceVelocity));
      const v = outgoing.velocity;
      expect(v.x * normal.x + v.y * normal.y + (v.z + 2) * normal.z).toBeGreaterThan(0);
    }
  }

  function checkSpeeds(forward: number, speed: number): void {
    for (const spin of [-500, -100, 0, 100, 500]) {
      for (const x of [-0.074, -0.035, 0, 0.035, 0.074]) {
        const ball = feed(speed, 0, x);
        ball.velocity.x = 2;
        ball.angularVelocity = { x: spin, y: -spin / 2, z: 15 };
        const hit = strike(ball, blade(forward, -1));
        const before = energy(hit.incoming, hit.surfaceVelocity);
        const after = energy(hit.outgoing, hit.surfaceVelocity);
        expect(after).toBeLessThan(before);
        expect(hit.outgoing.velocity.z).toBeLessThan(-forward);
      }
    }
  }
  for (const forward of [-1, 0, 3, 7])
    for (const speed of [1.25, 2, 6, 12, 24])
      checkSpeeds(forward, speed);
});
