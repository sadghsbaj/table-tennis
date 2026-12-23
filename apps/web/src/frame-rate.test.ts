import { expect, test, vi } from "vitest";

import { createFrameMeter } from "./frame-rate";

test("reports the actual display cadence twice a second", () => {
  for (const fps of [30, 60, 144, 240]) {
    const publish = vi.fn();
    const meter = createFrameMeter(publish);
    for (let frame = 0; frame <= fps; frame++)
      meter.frame(frame * 1000 / fps);
    expect(publish.mock.calls).toEqual([[fps], [fps]]);
  }
});

test("includes slow frames and skips time spent paused", () => {
  const publish = vi.fn();
  const meter = createFrameMeter(publish);
  for (const time of [0, 10, 40, 100, 350, 625])
    meter.frame(time);
  expect(publish).toHaveBeenLastCalledWith(8);
  meter.reset();
  meter.frame(60000);
  expect(publish).toHaveBeenLastCalledWith(null);
  meter.frame(60500);
  expect(publish).toHaveBeenLastCalledWith(2);
});
