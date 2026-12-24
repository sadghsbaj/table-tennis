import { expect, test } from "vitest";

import { InputBuffer } from "../input/buffer";
import { createPractice, type PracticeImpact } from "../rendering/court/practice";
import { traceFlight } from "../rendering/court/trajectory";

import { contactCue } from "./contacts";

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
  expect(here.paddle).toBe(true);
});

test("the table sample is silent for a resting ball", () => {
  const hit = traceFlight({ kind: "drop", height: 0.35 }, "gravity").impact;
  if (!hit)
    throw new Error("Missing bounce");
  expect(contactCue(hit, 0)?.paddle).toBe(false);
  expect(contactCue({ ...hit, outgoing: hit.incoming }, 0)).toBeUndefined();
});
