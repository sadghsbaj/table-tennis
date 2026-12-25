import {
  DEFAULT_LINK,
  LatencyRally,
  type LinkSettings,
  type PartnerBody,
} from "@table-tennis/game";
import { Vector3 } from "three";
import { expect, test } from "vitest";

import { InputBuffer } from "../../input/buffer";

import { createPractice } from "./practice";
import { sampleFlight } from "./trajectory";

function replay(
  playback: LinkSettings["playback"],
  options: Partial<LinkSettings> = {},
  body?: PartnerBody,
): {
  jump: number;
  contacts: string[];
  near: Vector3[];
  stats: LatencyRally["stats"];
  peakBuffer: number;
} {
  const net = new LatencyRally({ ...DEFAULT_LINK, ...options, playback });
  const input = new InputBuffer();
  const ball = new Vector3();
  const previous = new Vector3();
  const near: Vector3[] = [];
  const contacts: string[] = [];
  let jump = 0;
  let peakBuffer = 0;
  const practice = createPractice(
    (path, time) => sampleFlight(path, time, ball),
    undefined,
    undefined,
    { block: true },
    Object.assign(() => undefined, { body }),
  );
  practice.setLink(() => net);
  practice.setInput({
    step: (t) => input.consume(t),
    skipTo: (t) => input.skipTo(t),
    reset: () => input.clear(),
  });
  practice.setImpactListener((event) => contacts.push(event === "feed" ? event : event.kind));
  for (let frame = 0; frame < 6 * 120; frame++) {
    previous.copy(ball);
    practice.advance(frame * 1000 / 120);
    peakBuffer = Math.max(peakBuffer, net.stats.buffer);
    if (frame > 0)
      jump = Math.max(jump, ball.distanceTo(previous));
    if (ball.z > 1.12)
      near.push(ball.clone());
  }
  return { jump, contacts, near, stats: net.stats, peakBuffer };
}

test("buffering removes the remote jump while preserving near contacts and sound", () => {
  const smooth = replay("Smooth");
  const raw = replay("Raw");
  expect(raw.jump).toBeGreaterThan(0.35);
  expect(smooth.jump).toBeLessThan(0.09);
  expect(smooth.contacts).toEqual(raw.contacts);
  expect(smooth.near.length).toBeGreaterThan(30);
  expect(smooth.near).toEqual(raw.near);
});

test.each([40, 80, 120, 200])("hybrid keeps the near flight in sync at %i ms with packet gaps", (
  ping,
) => {
  const settings = { ping, jitter: 30, loss: 5, outage: 150 };
  const hybrid = replay("Hybrid", settings);
  const raw = replay("Raw", settings);
  const local = replay("Raw", { ping: 0 });
  expect(hybrid.contacts).toEqual(local.contacts);
  expect(hybrid.near).toEqual(raw.near);
  expect(hybrid.jump).toBeLessThan(0.09);
});

test(
  "an unexpected body deflection overrides a forecast without awarding the bot a hit",
  () => {
    const arm = { a: { x: 0, y: 0.72, z: -1.08 }, b: { x: 0, y: 1.55, z: -1.08 } };
    const body: PartnerBody = () => [{ part: "arm", radius: 0.06, from: arm, to: arm }];
    const raw = replay("Raw", { ping: 120 }, body);
    const hybrid = replay("Hybrid", { ping: 120 }, body);
    expect(hybrid.contacts.filter((hit) => hit === "body")).toHaveLength(1);
    expect(hybrid.stats.corrections).toBe(0);
    expect(hybrid.stats.returns).toBe(raw.stats.returns);
    expect(hybrid.contacts).toEqual(raw.contacts);
    expect(hybrid.near).toEqual(raw.near);
  },
);

test("steady hybrid playback spends less time buffered than smooth", () => {
  for (const ping of [40, 80, 120, 200]) {
    const smooth = replay("Smooth", { ping });
    const hybrid = replay("Hybrid", { ping });
    expect(hybrid.peakBuffer).toBeLessThan(smooth.peakBuffer / 2);
    expect(hybrid.contacts).toEqual(replay("Raw", { ping: 0 }).contacts);
  }
});
