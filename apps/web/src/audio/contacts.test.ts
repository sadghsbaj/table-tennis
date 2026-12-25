import { createGameState, createTraining, SIMULATION_HZ, stepFootwork } from "@table-tennis/game";
import { expect, test } from "vitest";

import { InputBuffer } from "../input/buffer";
import { createPractice, type PracticeImpact } from "../rendering/court/practice";
import { partnerStep, Stride, type Footfall } from "../rendering/court/steps";
import { traceFlight } from "../rendering/court/trajectory";

import { contactCue } from "./contacts";
import { reflection } from "./hall";

function exchange(fps: number): PracticeImpact[] {
  const events: PracticeImpact[] = [];
  const practice = createPractice(() => {}, undefined, undefined, { block: true }, () => {});
  const input = new InputBuffer();
  practice.setImpactListener((event) => events.push(event));
  practice.setInput({
    step: (time) => input.consume(time),
    skipTo: (time) => input.skipTo(time),
    reset: () => input.clear(),
  });
  for (let frame = 0; frame <= fps * 2; frame++)
    practice.advance(frame * 1000 / fps);
  practice.setPaused(true);
  for (let frame = 0; frame <= fps; frame++)
    practice.advance(2000 + frame * 1000 / fps);
  practice.setPaused(false);
  for (let frame = 0; frame <= fps; frame++)
    practice.advance(3000 + frame * 1000 / fps);
  return events;
}

test(
  "a feed and each contact play once, even across a pause and at different frame rates",
  () => {
    const reference = exchange(120);
    expect(reference.map((e) => e === "feed" ? e : e.kind)).toEqual([
      "feed",
      "table",
      "paddle",
      "table",
      "paddle",
      "table",
    ]);
    for (const fps of [30, 60, 144, 240])
      expect(exchange(fps)).toEqual(reference);
  },
);

test("distance, impact strength and lateral position are audible", () => {
  const events = exchange(60);
  const blade = events.at(2);
  if (!blade || blade === "feed" || blade.kind !== "paddle")
    throw new Error("Missing paddle contact");
  const here = contactCue(blade, -0.5);
  const away = contactCue({ ...blade, point: { ...blade.point, z: -1.4 } }, 0.5);
  const serve = contactCue("feed", 0);
  if (!here || !away || !serve)
    throw new Error("Missing contact sound");
  expect(here.pan).toBeGreaterThan(0);
  expect(away.pan).toBeLessThan(0);
  expect(away.gain).toBeLessThan(here.gain);
  expect(serve.rate).toBeLessThan(here.rate);
  expect(here.sound).toBe("paddle");
});

test("the table sample is silent for a resting ball", () => {
  const hit = traceFlight({ kind: "drop", height: 0.35 }, "gravity").impact;
  if (!hit)
    throw new Error("Missing bounce");
  expect(contactCue(hit, 0)?.sound).toBe("table");
  expect(contactCue({ ...hit, outgoing: hit.incoming }, 0)).toBeUndefined();
});

test("each contact material has its own sound or pitch", () => {
  const hit = traceFlight({ kind: "drop", height: 0.35 }, "gravity").impact;
  if (!hit)
    throw new Error("Missing bounce");
  const cues = (["paddle", "table", "edge", "post", "side", "net", "cord"] as const).map(
    (kind) => contactCue({ ...hit, kind }, 0),
  );
  expect(new Set(cues.map((cue) => cue?.rate)).size).toBe(cues.length);
  expect(contactCue({ ...hit, kind: "body" }, 0)?.sound).toBe("body");
});

test("the stereo room leaves the attack clear and fades out", () => {
  const energy = (data: Float32Array): number => data.reduce((sum, n) => sum + n * n, 0);
  for (const rate of [44100, 48000, 96000]) {
    const left = new Float32Array(rate * 0.76);
    const right = left.slice();
    reflection(left, rate, false);
    reflection(right, rate, true);
    expect(energy(left.slice(0, rate * 0.012))).toBe(0);
    expect(energy(left.slice(0, rate * 0.016))).toBeGreaterThan(0);
    expect(energy(right.slice(0, rate * 0.016))).toBe(0);
    expect(energy(left.slice(rate * 0.6))).toBeLessThan(0.00001);
    expect(energy(left)).toBeLessThan(0.3);
  }
});

test("side steps and a single skid on reversal follow travel at any display rate", () => {
  function run(fps: number): Footfall[] {
    const steps: Footfall[] = [];
    const practice = createPractice(() => {});
    practice.setStepListener((step) => steps.push(step));
    const input = new InputBuffer();
    practice.setInput({
      step: (time) => input.consume(time),
      reset: () => input.clear(),
      skipTo: (time) => input.skipTo(time),
    });
    input.push({ time: 10, kind: "key", code: "KeyD", down: true });
    input.push({ time: 405, kind: "key", code: "KeyD", down: false });
    input.push({ time: 405, kind: "key", code: "KeyA", down: true });
    for (let frame = 0; frame <= fps; frame++)
      practice.advance(frame * 1000 / fps);
    const count = steps.length;
    practice.setPaused(true);
    for (let frame = 1; frame <= fps; frame++)
      practice.advance(1000 + frame * 1000 / fps);
    expect(steps).toHaveLength(count);
    return steps;
  }
  const reference = run(120);
  expect(reference.length).toBeGreaterThan(3);
  expect(reference.filter((step) => step.skid > 0)).toHaveLength(1);
  for (const fps of [30, 60, 144, 240])
    expect(run(fps)).toEqual(reference);
});

test("a wide counter plants both shoes and recovers with a single squeak", () => {
  const state = createTraining();
  state.counter = {
    start: state.partner,
    contact: { ...state.partner, yaw: 0, position: { x: 0.69, y: 1, z: -1.42 } },
    speed: { x: 0, y: 0, z: 0 },
    at: 100.5,
    duration: 60,
  };
  const events: Footfall[] = [];
  for (state.age = 0; state.age < 200; state.age++) {
    const event = partnerStep(state, 0);
    if (event)
      events.push(event);
  }
  expect(events).toHaveLength(4);
  expect(events.filter((step) => step.skid > 0)).toHaveLength(1);
  expect(events[0]?.offset).toBeGreaterThan(0.7);
  expect(events.every((step) => step.away)).toBe(true);
});

test("stopping normally and covering a short ball keep the footfalls quiet", () => {
  const seat = createGameState("singles").home.at(0);
  if (!seat)
    throw new Error("Missing player");
  const stride = new Stride();
  const events: Footfall[] = [];
  const state = createTraining();
  state.counter = {
    start: state.partner,
    contact: { ...state.partner, yaw: 0, position: { x: 0.37, y: 1, z: -1.42 } },
    speed: { x: 0, y: 0, z: 0 },
    at: 100.5,
    duration: 35,
  };
  for (state.age = 0; state.age < 200; state.age++) {
    stepFootwork(seat, { right: state.age < 40 ? 1 : 0, forward: 0 });
    stride.update(seat, state, (step) => events.push(step));
  }
  expect(events.some((event) => event.away)).toBe(true);
  expect(events.some((event) => !event.away)).toBe(true);
  expect(events.every((event) => event.skid === 0)).toBe(true);
});

test("both ends share a quiet interval even during repeated hard cuts", () => {
  const seat = createGameState("singles").home.at(0);
  if (!seat)
    throw new Error("Missing player");
  const stride = new Stride();
  const squeaks: number[] = [];
  const state = createTraining();
  state.counter = {
    start: state.partner,
    contact: { ...state.partner, yaw: 0, position: { x: 0.69, y: 1, z: -1.42 } },
    speed: { x: 0, y: 0, z: 0 },
    at: 100.5,
    duration: 60,
  };
  let steps = 0;
  for (state.age = 0; state.age < 6 * SIMULATION_HZ; state.age++) {
    const right = Math.floor(state.age / 48) % 2 ? -1 : 1;
    stepFootwork(seat, { right, forward: 0 });
    stride.update(seat, state, (step) => {
      steps++;
      if (step.skid > 0)
        squeaks.push(state.age);
    });
  }
  expect(steps).toBeGreaterThan(20);
  expect(squeaks).toEqual([48, 384]);
});
