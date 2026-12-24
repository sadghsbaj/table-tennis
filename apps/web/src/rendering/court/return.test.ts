import { BALL, BLADE, SIMULATION_HZ, stepCourtFlight, type PaddlePose } from "@table-tennis/game";
import { Object3D, Vector3 } from "three";
import { expect, test } from "vitest";

import { InputBuffer } from "../../input/buffer";

import { poseBlade } from "./paddle";
import { createPractice } from "./practice";
import { sampleFlight, type FlightPath } from "./trajectory";

test("the moving rubber meets the ball at the rendered point with its local velocity", () => {
  const mesh = new Object3D();
  const from = { position: { x: 0.1, y: 1, z: 1.6 }, pitch: 0.15, yaw: -0.3, roll: 0.7 };
  const to = { position: { x: 0.11, y: 1.01, z: 1.58 }, pitch: 0.08, yaw: -0.2, roll: 0.85 };
  const alpha = 0.37;
  const time = alpha / SIMULATION_HZ;
  function point(fraction: number, offset = 0): Vector3 {
    poseBlade(mesh, from, to, fraction);
    const depth = BLADE.thickness / 2 + BLADE.rubberThickness;
    return mesh.localToWorld(new Vector3(0.048, 0.04, -depth - offset));
  }
  const position = point(alpha, BALL.radius);
  position.y += 4.905 * time ** 2;
  position.z -= 5 * time;
  const ball = { position, velocity: { x: 0, y: 0, z: 5 }, angularVelocity: { x: 0, y: 0, z: 0 } };
  const hit = stepCourtFlight(ball, "gravity", { from, to }).at(0);
  if (hit?.kind !== "paddle")
    throw new Error("Missing contact on the visible rubber");
  expect(hit.time).toBeCloseTo(time, 10);
  expect(point(alpha).distanceTo(hit.point)).toBeLessThan(1e-9);
  const h = 0.00001;
  const speed = point(alpha + h).sub(point(alpha - h)).multiplyScalar(SIMULATION_HZ / (2 * h));
  expect(speed.distanceTo(hit.surfaceVelocity)).toBeLessThan(1e-7);
});

interface Replay {
  contacts: FlightPath["contacts"];
  position: Vector3;
  blade: PaddlePose | undefined;
}

function replay(
  fps: number,
  push: number,
  stance: "backhand" | "forehand" | "wide" = "backhand",
  lateral = 0,
  packetTicks = 1,
): Replay {
  const input = new InputBuffer();
  const ms = 1000 / SIMULATION_HZ;
  input.push({ kind: "motion", time: ms * 1.5, dx: stance === "backhand" ? -104 : 120, dy: 110 });
  if (stance === "forehand")
    input.push({ kind: "motion", time: ms * 48.5, dx: -224, dy: 0 });
  if (stance === "wide")
    input.push({ kind: "motion", time: ms * 150.5, dx: -70, dy: 0 });
  const start = stance === "wide" ? 170 : 184;
  for (let tick = start; tick < start + 24; tick += packetTicks)
    input.push({
      kind: "motion",
      time: (tick + 0.5) * ms,
      dx: lateral * packetTicks,
      dy: -push * packetTicks,
    });
  return playFeed(input, fps);
}

function playFeed(input: InputBuffer, fps: number): Replay {
  const position = new Vector3();
  let contacts: FlightPath["contacts"] = [];
  let blade: PaddlePose | undefined;
  const practice = createPractice(
    (path, time) => {
      contacts = path.contacts;
      sampleFlight(path, time, position);
    },
    (_, pose) => blade = pose,
  );
  practice.setInput({
    step: (time) => input.consume(time),
    skipTo: (time) => input.skipTo(time),
    reset: () => input.clear(),
  });
  for (let frame = 0; frame * 1000 < 2200 * fps; frame++)
    practice.advance(1000 * frame / fps);
  practice.advance(2200);
  return { contacts, position, blade };
}

test("a step into a straight push carries the blade and its momentum through contact", () => {
  function push(fps: number, step: boolean): Replay {
    const input = new InputBuffer();
    const ms = 1000 / SIMULATION_HZ;
    input.push({ kind: "motion", time: ms * 1.5, dx: 0, dy: 110 });
    if (step) {
      input.push({ kind: "key", time: ms * 182.5, code: "KeyA", down: true });
      input.push({ kind: "key", time: ms * 192.5, code: "KeyA", down: false });
    }
    for (let tick = 184; tick < 208; tick++)
      input.push({ kind: "motion", time: (tick + 0.5) * ms, dx: 0, dy: -18 });
    return playFeed(input, fps);
  }
  expect(push(120, false).contacts.map((hit) => hit.kind)).toEqual(["table"]);
  const reference = push(120, true);
  expect(reference.contacts.map((hit) => hit.kind)).toEqual(["table", "paddle", "table"]);
  const hit = reference.contacts.at(1);
  if (hit?.kind !== "paddle")
    throw new Error("Missing contact during the step");
  expect(hit.surfaceVelocity.x).toBeCloseTo(-1.57, 2);
  expect(reference.contacts.at(2)?.point.x).toBeCloseTo(-0.23, 2);
  expect(reference.contacts.at(2)?.point.z).toBeCloseTo(-0.49, 2);
  for (const fps of [30, 60, 144, 240])
    expect(push(fps, true)).toEqual(reference);
});

test("a mouse stroke lands across the net at the same place from 30 to 240 FPS", () => {
  const reference = replay(120, 18);
  expect(reference.contacts.map((hit) => hit.kind)).toEqual(["table", "paddle", "table"]);
  const hit = reference.contacts.at(1);
  expect(hit?.time).toBeCloseTo(0.8485, 4);
  expect(hit?.outgoing.velocity.z).toBeCloseTo(-5.97, 2);
  expect(reference.contacts.at(2)?.point.z).toBeCloseTo(-0.58, 2);
  expect(reference.contacts.at(2)?.point.x).toBeCloseTo(0, 2);
  for (const fps of [30, 60, 144, 240])
    expect(replay(fps, 18)).toEqual(reference);
});

test("the same feed can fall short, catch the net, land deeper or go long", () => {
  expect(replay(120, 0).contacts.at(2)?.point.z).toBeGreaterThan(0);
  expect(replay(120, 6).contacts.at(2)?.point.z).toBeGreaterThan(0);
  expect(replay(120, 8).contacts.at(2)?.kind).toBe("net");
  expect(replay(120, 12).contacts.at(2)?.point.z).toBeCloseTo(-0.39, 2);
  expect(replay(120, 32).contacts.at(2)?.point.z).toBeCloseTo(-0.98, 2);
  const long = replay(120, 54);
  expect(long.contacts.map((hit) => hit.kind)).toEqual(["table", "paddle"]);
  expect(long.position.z).toBeLessThan(-1.37);
  expect(long.position.y).toBeLessThan(0.76);
});

test(
  "both faces keep a broad range of pushes playable with progressively deeper landings",
  () => {
    for (const side of ["forehand", "backhand"] as const) {
      let depth = 0;
      for (let push = 10; push <= 44; push++) {
        const { contacts } = replay(120, push, side);
        const landing = contacts.at(2);
        if (landing?.kind !== "table")
          throw new Error(`Missing clean landing for ${side} push ${push}`);
        expect(-landing.point.z).toBeGreaterThan(depth);
        depth = -landing.point.z;
      }
      expect(depth).toBeGreaterThan(1.3);
    }
  },
);

test("grouping the same mouse travel into larger packets keeps similar depth", () => {
  for (const push of [12, 18, 24, 32, 40]) {
    const reference = replay(120, push).contacts.at(2);
    if (reference?.kind !== "table")
      throw new Error("Missing reference landing");
    for (const ticks of [2, 3]) {
      const hit = replay(120, push, "backhand", 0, ticks).contacts.at(2);
      if (hit?.kind !== "table")
        throw new Error("Missing landing with grouped input");
      expect(Math.abs(hit.point.z - reference.point.z)).toBeLessThan(0.02);
    }
  }
});

test("a diagonal forehand crosses the elbow and lands on the opposite side", () => {
  const { contacts, blade } = replay(60, 18, "wide", -10);
  expect(blade?.yaw).toBeLessThan(-2);
  expect(contacts.map((hit) => hit.kind)).toEqual(["table", "paddle", "table"]);
  expect(contacts.at(2)?.point.x).toBeCloseTo(-0.53, 2);
  expect(contacts.at(2)?.point.z).toBeCloseTo(-0.63, 2);
});

test("either face can place the same feed left, straight and right without a turn", () => {
  for (const side of ["backhand", "forehand"] as const) {
    for (const direction of [-1, 0, 1]) {
      const { contacts, blade } = replay(120, 18, side, direction * 6);
      expect(contacts.map((hit) => hit.kind)).toEqual(["table", "paddle", "table"]);
      if (!blade)
        throw new Error("Missing practice paddle");
      expect(Math.cos(blade.yaw) * (side === "backhand" ? 1 : -1)).toBeGreaterThan(0.95);
      const landing = contacts.at(2)?.point;
      expect(landing?.z).toBeLessThan(-0.35);
      expect(landing?.x).toBeCloseTo(0.28 * direction, 1);
    }
  }
});
