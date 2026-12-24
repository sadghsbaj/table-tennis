import { BALL, BLADE, SIMULATION_HZ, stepCourtFlight, type PaddlePose } from "@table-tennis/game";
import { Object3D, Vector3 } from "three";
import { expect, test } from "vitest";

import { InputBuffer } from "../../input/buffer";

import { poseBlade } from "./paddle";
import { createPractice } from "./practice";
import { returnResult } from "./shots";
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
  input.push({ kind: "motion", time: ms * 1.5, dx: stance === "backhand" ? 0 : 224, dy: 110 });
  if (stance === "forehand")
    input.push({ kind: "motion", time: ms * 48.5, dx: -224, dy: 0 });
  if (stance === "wide")
    input.push({ kind: "motion", time: ms * 136.5, dx: -70, dy: 0 });
  const start = stance === "wide" ? 157 : 171;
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
  for (let frame = 0; frame * 1000 < 2450 * fps; frame++)
    practice.advance(1000 * frame / fps);
  practice.advance(2450);
  return { contacts, position, blade };
}

test("holding a mouse button leaves a diagonal stroke unchanged at 30 to 240 FPS", () => {
  const reference = brush(120, false, 1);
  expect(reference.contacts.at(2)?.point.z).toBeCloseTo(-0.64, 2);
  for (const fps of [30, 60, 144, 240])
    expect(brush(fps, false, 1, 1, true)).toEqual(reference);
});

test("both faces return from either end of the footwork area before reload", () => {
  const ms = 1000 / SIMULATION_HZ;
  function drive(code: string, start: number, push: number, flip: boolean): Replay {
    const input = new InputBuffer();
    input.push({ kind: "key", time: 1, code, down: true });
    input.push({ kind: "key", time: 800, code, down: false });
    input.push({ kind: "motion", time: 920, dx: 0, dy: 110 });
    if (flip)
      input.push({ kind: "flip", time: 950 });
    for (let tick = start; tick < start + 24; tick++)
      input.push({ kind: "motion", time: (tick + 0.5) * ms, dx: 0, dy: -push });
    return playFeed(input, 60);
  }
  for (const flip of [false, true]) {
    for (const [code, start] of [["KeyW", 149], ["KeyS", 185]] as const) {
      for (const shift of [-4, 0, 4]) {
        const soft = drive(code, start + shift, 24, flip).contacts;
        const firm = drive(code, start + shift, 52, flip).contacts;
        expect(soft.map((hit) => hit.kind)).toEqual(["table", "paddle", "table"]);
        expect(firm.map((hit) => hit.kind)).toEqual(["table", "paddle", "table"]);
        expect(soft.at(1)?.point.z).toBeCloseTo(code === "KeyS" ? 2 : 1.15, 1);
        expect(soft.at(2)?.point.z).toBeLessThan(-0.2);
        expect(soft.at(2)?.point.z).toBeGreaterThan(-0.7);
        expect(firm.at(2)?.point.z).toBeLessThan(-0.8);
      }
    }
  }
});

test("a step into a straight push carries the blade and its momentum through contact", () => {
  function push(fps: number, step: boolean): Replay {
    const input = new InputBuffer();
    const ms = 1000 / SIMULATION_HZ;
    input.push({ kind: "motion", time: ms * 1.5, dx: 172, dy: 110 });
    if (step) {
      input.push({ kind: "key", time: ms * 169.5, code: "KeyA", down: true });
      input.push({ kind: "key", time: ms * 179.5, code: "KeyA", down: false });
    }
    for (let tick = 171; tick < 195; tick++)
      input.push({ kind: "motion", time: (tick + 0.5) * ms, dx: 0, dy: -18 });
    return playFeed(input, fps);
  }
  expect(push(120, false).contacts.map((hit) => hit.kind)).toEqual(["table"]);
  const reference = push(120, true);
  expect(reference.contacts.map((hit) => hit.kind)).toEqual(["table", "paddle", "table"]);
  const hit = reference.contacts.at(1);
  if (hit?.kind !== "paddle")
    throw new Error("Missing contact during the step");
  expect(hit.surfaceVelocity.x).toBeCloseTo(-0.64, 2);
  expect(reference.contacts.at(2)?.point.x).toBeCloseTo(-0.11, 2);
  expect(reference.contacts.at(2)?.point.z).toBeCloseTo(-0.34, 2);
  for (const fps of [30, 60, 144, 240])
    expect(push(fps, true)).toEqual(reference);
});

test("a mouse stroke lands across the net at the same place from 30 to 240 FPS", () => {
  const reference = replay(120, 18);
  expect(reference.contacts.map((hit) => hit.kind)).toEqual(["table", "paddle", "table"]);
  const hit = reference.contacts.at(1);
  expect(hit?.time).toBeCloseTo(0.7342, 4);
  expect(hit?.outgoing.velocity.z).toBeCloseTo(-4.63, 2);
  expect(reference.contacts.at(2)?.point.z).toBeCloseTo(-0.39, 2);
  expect(reference.contacts.at(2)?.point.x).toBeCloseTo(-0.005, 3);
  for (const fps of [30, 60, 144, 240])
    expect(replay(fps, 18)).toEqual(reference);
});

test("the same feed can fall short, catch the net, land deeper or go long", () => {
  expect(replay(120, 0).contacts.at(2)?.point.z).toBeGreaterThan(0);
  expect(replay(120, 4).contacts.at(2)?.point.z).toBeGreaterThan(0);
  expect(replay(120, 6).contacts.at(2)?.kind).toBe("net");
  expect(replay(120, 8).contacts.at(2)?.point.z).toBeCloseTo(-0.23, 2);
  expect(replay(120, 68).contacts.at(2)?.point.z).toBeCloseTo(-0.90, 2);
  const long = replay(120, 170);
  expect(long.contacts.map((hit) => hit.kind)).toEqual(["table", "paddle"]);
  expect(long.position.z).toBeLessThan(-1.37);
  expect(long.position.y).toBeLessThan(0.76);
});

test(
  "both faces keep a broad range of pushes playable with progressively deeper landings",
  () => {
    for (const side of ["forehand", "backhand"] as const) {
      let depth = 0;
      for (let push = 8; push <= 145; push += push < 100 ? 1 : 5) {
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

test.each([-1, 1])("a short sideways brush clears the net and lands wide on side %i", (
  direction: number,
) => {
  for (const flip of [false, true]) {
    const input = new InputBuffer();
    if (flip)
      input.push({ kind: "flip", time: 50 });
    for (let tick = 168; tick < 176; tick++)
      input.push({
        kind: "motion",
        time: (tick + 0.5) * 1000 / SIMULATION_HZ,
        dx: direction * 8,
        dy: 0,
      });
    const { contacts } = playFeed(input, 60);
    const landing = contacts.at(2);
    if (landing?.kind !== "table")
      throw new Error("Missing clean drop shot");
    expect(landing.point.x * direction).toBeGreaterThan(0.5);
    expect(-landing.point.z).toBeGreaterThan(0);
    expect(-landing.point.z).toBeLessThan(0.25);
  }
});

test("a fast flick lifts the rubber and drives a topspin ball inside the end line", () => {
  for (const face of ["forehand", "backhand"] as const) {
    const reference = replay(120, 140, face);
    const hit = reference.contacts.at(1);
    if (hit?.kind !== "paddle")
      throw new Error("Missing drive");
    expect(hit.rim).toBe(false);
    expect(hit.surfaceVelocity.y).toBeGreaterThan(2);
    expect(hit.outgoing.angularVelocity.x).toBeLessThan(-95);
    expect(hit.outgoing.velocity.z).toBeLessThan(-12);
    expect(reference.contacts.at(2)?.kind).toBe("table");
    expect(reference.contacts.at(2)?.point.z).toBeCloseTo(-1.29, 2);
    for (const fps of [30, 60, 144, 240])
      expect(replay(fps, 140, face)).toEqual(reference);
    for (const packet of [2, 3]) {
      const landing = replay(120, 140, face, 0, packet).contacts.at(2);
      expect(landing?.kind).toBe("table");
      expect(landing?.point.z).toBeCloseTo(-1.29, 1);
    }
  }
});

test("accelerating then easing off preserves short, medium and deep placement", () => {
  function depth(start: number, peak: number): number {
    const input = new InputBuffer();
    input.push({ kind: "motion", time: 100, dx: 0, dy: 160 });
    for (let tick = 0; tick < 20; tick++) {
      const speed = peak * Math.sin(Math.PI * (tick + 0.5) / 20) ** 2;
      const time = (start + tick + 0.5) * 1000 / SIMULATION_HZ;
      input.push({ kind: "motion", time, dx: 0, dy: -speed });
    }
    const landing = playFeed(input, 60).contacts.at(2);
    if (landing?.kind !== "table")
      throw new Error("Missing landing after a variable-speed push");
    return -landing.point.z;
  }
  for (const start of [163, 167, 171]) {
    const short = depth(start, 12);
    expect(short).toBeGreaterThan(0.15);
    expect(short).toBeLessThan(0.30);
    const medium = depth(start, 32);
    expect(medium).toBeGreaterThan(0.4);
    expect(medium).toBeLessThan(0.65);
    expect(depth(start, 68)).toBeGreaterThan(0.8);
  }
});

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
  expect(contacts.at(2)?.point.x).toBeCloseTo(-0.51, 2);
  expect(contacts.at(2)?.point.z).toBeCloseTo(-0.46, 2);
});

test("either face can place the same feed left, straight and right without a turn", () => {
  for (const side of ["backhand", "forehand"] as const) {
    for (const direction of [-1, 0, 1]) {
      const { contacts, blade } = replay(120, 24, side, direction * 6);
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

test("either rubber reaches a feed 15 cm off centre but still misses at 24 cm", () => {
  function push(offset: number, flip: boolean, fps: number): Replay {
    const input = new InputBuffer();
    input.push({ kind: "motion", time: 10, dx: offset * 8, dy: 110 });
    if (flip)
      input.push({ kind: "flip", time: 70 });
    for (let tick = 171; tick < 195; tick++)
      input.push({ kind: "motion", time: (tick + 0.5) * 1000 / SIMULATION_HZ, dx: 0, dy: -32 });
    return playFeed(input, fps);
  }
  for (const flip of [true, false]) {
    for (const dir of [-1, 1]) {
      const saved = push(dir * 15, flip, 120);
      expect(saved.contacts.slice(0, 3).map((hit) => hit.kind)).toEqual([
        "table",
        "paddle",
        "table",
      ]);
      const hit = saved.contacts.at(1);
      if (hit?.kind !== "paddle")
        throw new Error("Missing assisted contact");
      expect(hit.rim).toBe(false);
      expect(Math.abs(hit.outgoing.angularVelocity.y)).toBeLessThan(1);
      expect(saved.contacts.at(2)?.point.x).toBeCloseTo(0, 2);
      expect(saved.contacts.at(2)?.point.z).toBeLessThan(-0.25);
      expect(push(dir * 15, flip, 30)).toEqual(saved);
      expect(push(dir * 24, flip, 120).contacts.map((event) => event.kind)).toEqual(["table"]);
    }
  }
});

function brush(fps: number, flip: boolean, direction: number, packet = 1, held = false): Replay {
  const input = new InputBuffer();
  input.push({ kind: "motion", time: 10, dx: 0, dy: 110 });
  if (flip)
    input.push({ kind: "flip", time: 70 });
  if (held)
    input.push({ kind: "primary", time: 1000, down: true });
  for (let tick = 165; tick < 189; tick += packet) {
    const time = (tick + 0.5) * 1000 / SIMULATION_HZ;
    const dx = tick >= 171 ? direction * 16 * packet : 0;
    input.push({ kind: "motion", time, dx, dy: -32 * packet });
  }
  return playFeed(input, fps);
}

test("a late sweep on either rubber bends back from the initial heading", () => {
  for (const flip of [true, false]) {
    for (const dir of [-1, 1]) {
      const reference = brush(120, flip, dir);
      const { contacts, position } = reference;
      const hit = contacts.at(1);
      const landing = contacts.at(2);
      if (hit?.kind !== "paddle" || landing?.kind !== "table")
        throw new Error("Missing curved return");
      expect(dir * hit.outgoing.angularVelocity.y).toBeGreaterThan(60);
      expect(dir * landing.point.x).toBeGreaterThan(0.3);
      const label = returnResult(contacts, hit, landing.time, position);
      expect(label).toMatch(dir > 0 ? /Curved [56] cm left/ : /Curved [56] cm right/);
      for (const fps of [30, 60, 144, 240])
        expect(brush(fps, flip, dir)).toEqual(reference);
    }
  }
});

test("a diagonal aims and a late brush adds spin even with grouped mouse input", () => {
  for (const packet of [1, 2, 3]) {
    const { contacts, position } = replay(120, 32, "backhand", 6, packet);
    const aim = contacts.at(1);
    const curve = brush(120, false, 1, packet).contacts.at(1);
    if (aim?.kind !== "paddle" || curve?.kind !== "paddle")
      throw new Error("Missing contact");
    expect(aim.outgoing.angularVelocity.y).toBeLessThan(30);
    expect(contacts.at(2)?.point.x).toBeCloseTo(0.27, 1);
    expect(returnResult(contacts, aim, 2, position)).not.toContain("Curved");
    expect(curve.outgoing.angularVelocity.y).toBeGreaterThan(60);
    expect(curve.outgoing.angularVelocity.y).toBeLessThan(80);
  }
});
