import { expect, test } from "vitest";

import { Channel, linkFor, profileFor } from "./link";

test("the two added round trips follow the browser, even when changing server", () => {
  for (const [key, a, b] of [["split", 20, 90], ["reverse", 90, 20]] as const) {
    const profile = profileFor(key);
    const first = new Channel(linkFor(profile, 0, false), 0);
    const second = new Channel(linkFor(profile, 0, true), 2);
    expect(first.schedule(0, true)).toBe(a / 2);
    expect(second.schedule(0, true)).toBe(b / 2);
  }
  expect(profileFor("constructor")).toBeUndefined();
  expect(linkFor(undefined, 120, true).rtt).toBe(120);
});

test("jitter and stalls are repeatable, ordered and staggered in four directions", () => {
  const stream = (id: number): number[] => {
    const channel = new Channel(linkFor("stalls", 0, id >= 2), id);
    return Array.from({ length: 850 }, (_, i) => channel.schedule(i * 16, true));
  };
  const peaks = new Set<number>();
  for (const id of [0, 1, 2, 3]) {
    const due = stream(id);
    expect(due).toEqual(stream(id));
    expect(due).toEqual([...due].sort((a, b) => a - b));
    const i = due.findIndex((time, index) => time - index * 16 > 150);
    expect(i).toBeGreaterThan(0);
    expect(due[i + 5]).toBe(due[i]);
    peaks.add(i);
  }
  expect(peaks.size).toBe(4);
});
