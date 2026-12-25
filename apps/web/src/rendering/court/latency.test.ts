import { DEFAULT_LINK, LatencyRally } from "@table-tennis/game";
import { Vector3 } from "three";
import { expect, test } from "vitest";

import { InputBuffer } from "../../input/buffer";

import { createPractice } from "./practice";
import { sampleFlight } from "./trajectory";

function replay(smooth: boolean): { jump: number; contacts: string[]; near: Vector3[] } {
  const net = new LatencyRally({ ...DEFAULT_LINK, smooth });
  const input = new InputBuffer();
  const ball = new Vector3();
  const previous = new Vector3();
  const near: Vector3[] = [];
  const contacts: string[] = [];
  let jump = 0;
  const practice = createPractice(
    (path, time) => sampleFlight(path, time, ball),
    undefined,
    undefined,
    { block: true },
    () => undefined,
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
    if (frame > 0)
      jump = Math.max(jump, ball.distanceTo(previous));
    if (ball.z > 1.12)
      near.push(ball.clone());
  }
  return { jump, contacts, near };
}

test("buffering removes the remote jump while preserving near contacts and sound", () => {
  const smooth = replay(true);
  const raw = replay(false);
  expect(raw.jump).toBeGreaterThan(0.35);
  expect(smooth.jump).toBeLessThan(0.09);
  expect(smooth.contacts).toEqual(raw.contacts);
  expect(smooth.near.length).toBeGreaterThan(30);
  expect(smooth.near).toEqual(raw.near);
});
