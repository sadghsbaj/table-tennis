import { BALL, SIMULATION_HZ, TABLE } from "@table-tennis/game";
import { Quaternion, Vector3 } from "three";
import { expect, test } from "vitest";

import { shotResult, shots } from "./shots";
import { launchLimits, sampleFlight, traceFlight } from "./trajectory";

function values({ min, max, step }: { min: number; max: number; step: number }): number[] {
  const count = Math.round((max - min) / step) + 1;
  return Array.from({ length: count }, (_, index) => min + index * step);
}

test("drop height measures the gap below the ball and ends between ticks", () => {
  const centre = new Vector3();
  for (const height of values(launchLimits.height)) {
    const path = traceFlight({ kind: "drop", height }, "gravity");
    const seconds = Math.sqrt(2 * height / 9.81);
    // At 120 Hz, linear interpolation stays within 0.1 mm of the parabola.
    expect(Math.abs(path.duration - seconds)).toBeLessThan(0.0001);
    sampleFlight(path, 0, centre);
    expect(centre.y - BALL.radius - TABLE.height).toBeCloseTo(height, 12);
    const start = centre.clone();
    sampleFlight(path, seconds / 2, centre);
    expect(Math.abs(centre.y - (start.y - height / 4))).toBeLessThan(0.0001);
    sampleFlight(path, path.duration, centre);
    expect(centre.y - BALL.radius).toBeCloseTo(TABLE.height, 12);
    expect(centre.x).toBe(start.x);
    expect(centre.z).toBe(start.z);
  }
});

test("every gravity-only shot clears the net and reaches the far side of the table", () => {
  const centre = new Vector3();
  for (const speed of values(launchLimits.speed)) {
    for (const angle of values(launchLimits.angle)) {
      const path = traceFlight({ kind: "shot", speed, angle, topspin: 0, sidespin: 0 }, "gravity");
      sampleFlight(path, 0, centre);
      const start = centre.clone();
      sampleFlight(path, path.duration, centre);
      expect(centre.y - BALL.radius).toBeCloseTo(TABLE.height, 12);
      expect(centre.z).toBeLessThan(0);
      expect(centre.z).toBeGreaterThan(-TABLE.length / 2);
      expect(Math.abs(centre.x)).toBeLessThan(TABLE.width / 2);
      // Horizontal speed is constant. Include the whole ball as it passes the net.
      const secondsPerMetre = path.duration / (start.z - centre.z);
      for (const z of [BALL.radius, 0, -BALL.radius]) {
        sampleFlight(path, (start.z - z) * secondsPerMetre, centre);
        expect(centre.y - BALL.radius).toBeGreaterThan(TABLE.height + TABLE.netHeight);
      }
    }
  }
});

test("the launch angle divides speed between vertical and horizontal motion", () => {
  const path = traceFlight(
    { kind: "shot", speed: 4.5, angle: 20, topspin: 0, sidespin: 0 },
    "gravity",
  );
  const centre = new Vector3();
  sampleFlight(path, 0, centre);
  const start = centre.clone();
  sampleFlight(path, 0.2, centre);
  const angle = 20 * Math.PI / 180;
  expect(centre.y).toBeCloseTo(start.y + 0.9 * Math.sin(angle) - 0.1962, 12);
  expect(Math.hypot(centre.x - start.x, centre.z - start.z)).toBeCloseTo(0.9 * Math.cos(angle), 12);
  sampleFlight(path, 0, centre);
  expect(centre).toEqual(start);
});

const flat = { kind: "shot", speed: 4.5, angle: 20, topspin: 0, sidespin: 0 } as const;

test("the comparison isolates drag from topspin, backspin and sideways curvature", () => {
  const baseline = traceFlight(flat, "gravity");
  const drag = traceFlight(flat, "air");
  const top = traceFlight({ ...flat, topspin: 30 }, "air");
  const back = traceFlight({ ...flat, topspin: -30 }, "air");
  const left = traceFlight({ ...flat, sidespin: -50 }, "air");
  const right = traceFlight({ ...flat, sidespin: 50 }, "air");
  expect(baseline.end.z).toBeLessThan(drag.end.z);
  expect(top.end.z).toBeGreaterThan(drag.end.z);
  expect(back.end.z).toBeLessThan(drag.end.z);
  expect(left.end.x).toBeLessThan(drag.end.x);
  expect(right.end.x).toBeGreaterThan(drag.end.x);
  expect(top.end.distanceTo(drag.end)).toBeCloseTo(0.11, 2);
});

test("spin can turn a legal shot into a net hit and the preview ends at contact", () => {
  const short = { ...flat, speed: 4, angle: 20 };
  expect(traceFlight(short, "air").net).toBe(false);
  const path = traceFlight({ ...short, topspin: 50 }, "air");
  expect(path.net).toBe(true);
  const centre = new Vector3();
  sampleFlight(path, path.duration + 1, centre);
  const clearance = Math.max(0, centre.y - TABLE.height - TABLE.netHeight);
  expect(Math.hypot(centre.z, clearance)).toBeCloseTo(BALL.radius, 12);
  expect(centre.distanceTo(path.end)).toBeLessThan(1e-12);
});

test("scrubbing mixed spin keeps the true direction beyond half a turn per tick", () => {
  const path = traceFlight({ ...flat, topspin: 50, sidespin: -50 }, "air");
  const centre = new Vector3();
  const rotation = new Quaternion();
  const speed = 2 * Math.PI * Math.hypot(50, 50);
  for (const t of [0.2, 0, 0.5 / SIMULATION_HZ, 0.2]) {
    sampleFlight(path, t, centre, rotation);
    const angle = speed * (1 - Math.exp(-0.08 * t)) / 0.08;
    const expected = new Quaternion().setFromAxisAngle(path.axis, angle);
    expect(rotation.angleTo(expected)).toBeLessThan(0.001);
  }
});

test("the first landing stays fixed while the preview follows the next arc", () => {
  const shot = { ...flat, topspin: 30 };
  const path = traceFlight(shot, "air", true);
  const first = traceFlight(shot, "air");
  const hit = path.impact;
  if (!hit)
    throw new Error("Missing table contact");
  expect(hit.position).toEqual(first.end);
  expect(hit.time).toBe(first.duration);
  const centre = new Vector3();
  for (const time of [hit.time + 0.0001, hit.time - 0.0001, path.duration / 2]) {
    sampleFlight(path, time, centre);
    expect(centre.y).toBeGreaterThan(TABLE.height + BALL.radius);
  }
  sampleFlight(path, hit.time, centre);
  expect(centre.distanceTo(hit.position)).toBeLessThan(1e-12);
  sampleFlight(path, path.duration + 1, centre);
  expect(centre.distanceTo(path.end)).toBeLessThan(1e-12);
  expect(path.duration).toBeGreaterThan(hit.time + 0.4);
  expect(path.end.z).toBeLessThan(-TABLE.length / 2);
});

test("rotation stays continuous at impact and turns about the outgoing world axis", () => {
  const shot = { ...flat, topspin: -40, sidespin: 45 };
  const path = traceFlight(shot, "air", true);
  const hit = path.impact;
  if (!hit)
    throw new Error("Missing table contact");
  const centre = new Vector3();
  const rotation = new Quaternion();
  const initial = new Quaternion().setFromAxisAngle(
    path.axis,
    2 * Math.PI * Math.hypot(40, 45) * (1 - Math.exp(-0.08 * hit.time)) / 0.08,
  );
  const spin = new Vector3().copy(hit.outgoing.angularVelocity);
  const after = spin.clone().normalize();
  expect(after.angleTo(path.axis)).toBeGreaterThan(0.1);
  for (const elapsed of [0.1, 0, 0.0001, 0.05, 0]) {
    const angle = spin.length() * (1 - Math.exp(-0.08 * elapsed)) / 0.08;
    const expected = new Quaternion().setFromAxisAngle(after, angle).multiply(initial);
    sampleFlight(path, hit.time + elapsed, centre, rotation);
    expect(rotation.angleTo(expected)).toBeLessThan(0.001);
  }
});

test(
  "all drop settings finish the rebound at table height without crossing the surface",
  () => {
    for (const height of values(launchLimits.height)) {
      const path = traceFlight({ kind: "drop", height }, "air", true);
      expect(path.end.y).toBeCloseTo(TABLE.height + BALL.radius, 12);
      expect(path.samples.every((s) => s.position.y >= TABLE.height + BALL.radius)).toBe(true);
      expect(path.duration).toBeGreaterThan(2 * Math.sqrt(2 * height / 9.81));
    }
  },
);

test("a cord hit can return to the home half or fall on the far half", () => {
  const shot = { ...flat, speed: 4, topspin: 5, angle: 17 };
  const path = traceFlight(shot, "air", true);
  expect(path.net).toBe(true);
  expect(path.impact?.kind).toBe("cord");
  expect(path.landing?.position.z).toBeLessThan(0);
  expect(path.impact?.position).toEqual(traceFlight(shot, "air").end);
  expect(shotResult(path)).toBe("Cord · in");
  expect(shotResult(traceFlight({ ...shot, angle: 16, topspin: 0 }, "air", true))).toBe(
    "Cord · short",
  );
});

test(
  "shot presets are reproducible launches and contact markers follow the simulated ball",
  () => {
    const outcomes = [];
    for (const { launch } of shots) {
      const path = traceFlight(launch, "air", true);
      outcomes.push(shotResult(path));
      const centre = new Vector3();
      const rotation = new Quaternion();
      for (const hit of path.contacts) {
        sampleFlight(path, hit.time, centre, rotation);
        expect(centre.distanceTo(hit.position)).toBeLessThan(1e-10);
        expect(rotation.length()).toBeCloseTo(1, 10);
      }
      sampleFlight(path, path.duration, centre);
      expect(centre.distanceTo(path.end)).toBeLessThan(1e-10);
    }
    expect(outcomes).toEqual([
      "In",
      "Net · short",
      "Cord · in",
      "Post · out",
      "Edge · in",
      "Out · side",
      "Out · wide",
      "Out · long",
    ]);
  },
);

test("a soft second graze settles on the cord without penetrating it", () => {
  for (const [speed, angle, sidespin] of [[4, 15, -20], [4, 15, 40], [4, 16, -25]] as const) {
    const shot = { ...flat, speed, angle, topspin: 20, sidespin };
    const path = traceFlight(shot, "air", true);
    expect(path.contacts.some((hit) => hit.kind === "cord")).toBe(true);
    for (const { position: p } of path.samples) {
      const distance = Math.hypot(p.z, Math.max(0, p.y - TABLE.height - TABLE.netHeight));
      expect(distance).toBeGreaterThanOrEqual(BALL.radius - 1e-9);
    }
  }
});

test("the ball stays above the cord as it rolls into a post", () => {
  const shot = {
    ...flat,
    origin: { x: 0.3, z: 1.15, heading: -0.279 },
    speed: 4,
    angle: 18,
    topspin: 25,
    sidespin: -5,
  };
  const path = traceFlight(shot, "air", true);
  const post = path.contacts.find((hit) => hit.kind === "post");
  if (!post)
    throw new Error("Missing post contact");
  const p = post.position;
  expect(Math.hypot(p.z, p.y - TABLE.height - TABLE.netHeight)).toBeCloseTo(BALL.radius, 8);
});
