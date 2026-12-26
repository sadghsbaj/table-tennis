import { SIMULATION_HZ } from "@table-tennis/game";
import { expect, test } from "vitest";

import { NetworkReport, networkSnapshot, quality } from "./diagnostics";
import { Prediction } from "./prediction";

function source(): Parameters<typeof networkSnapshot>[0] {
  const socket = { reconnects: 0, token: "secret-ticket", name: "private-name" };
  return {
    connected: true,
    playing: true,
    pings: [20, 32, 24],
    rtt: 24,
    p95: 32,
    peer: 36,
    gap: 41,
    lastFrame: 1000,
    lastPong: 900,
    prediction: new Prediction("home"),
    mismatches: 0,
    socket,
  };
}

test("recent round trips, gaps and stale measurements have distinct states", () => {
  const client = source();
  const current = networkSnapshot(client, 1010);
  expect(current).toMatchObject({ pingMs: 24, jitterMs: 10, peerPingMs: 36, frameAgeMs: 10 });
  expect(quality(current)).toBe("Stable");
  expect(quality(networkSnapshot(client, 1120))).toBe("Variable");
  expect(quality(networkSnapshot(client, 1300))).toBe("Stalled");
  client.pings.length = 1;
  expect(quality(networkSnapshot(client, 1010))).toBe("Measuring");
  client.pings.push(500, ...Array<number>(13).fill(20));
  expect(networkSnapshot(client, 1010).jitterMs).toBe(0);
  client.rtt = 170;
  expect(quality(networkSnapshot(client, 1010))).toBe("Slow");
  client.playing = false;
  const paused = networkSnapshot(client, 4000);
  expect(paused).toMatchObject({ pingMs: null, peerPingMs: null, jitterMs: null, frameAgeMs: 0 });
  expect(quality(paused)).toBe("Waiting");
  client.connected = false;
  expect(quality(networkSnapshot(client, 4000))).toBe("Offline");
});

test("exports include only the selected intervals and no socket or input data", () => {
  const client = source();
  const report = new NetworkReport("aa11bb22cc33", "home");
  const stop = report.record(client);
  expect(report.export().summary.medianMs).toBeNull();
  for (const ping of [42, 75, 12, 24]) {
    client.rtt = ping;
    client.lastPong = performance.now();
    client.observed?.("pong");
  }
  client.prediction.corrected?.(4.567);
  client.observed?.("gap", 133);
  client.observed?.("resync");
  client.observed?.("disconnect");
  stop();
  expect(client.observed).toBeUndefined();
  expect(client.prediction.corrected).toBeUndefined();
  const finish = report.record(client);
  client.prediction.confirmed.tick = 123;
  client.prediction.confirmed.match.bot = 1;
  client.observed?.("point");
  finish();
  const result = report.export();
  expect(result).toMatchObject({
    match: "aa11bb22cc33",
    side: "home",
    ticksPerSecond: SIMULATION_HZ,
    discardedEvents: 0,
    summary: {
      probes: 4,
      medianMs: 33,
      p95Ms: 75,
      maxPingMs: 75,
      meanJitterMs: 10,
      corrections: 1,
      peakCorrectionCm: 4.6,
      stalls: 1,
      longestStallMs: 133,
      resyncs: 1,
      disconnects: 1,
    },
  });
  expect(result.events.at(-2)).toMatchObject({ event: "point", tick: 123, home: 0, away: 1 });
  expect(JSON.stringify(result)).not.toMatch(/secret-ticket|private-name|socket|inputs|token|ball/);
});

test("a full recording retains the newest events in chronological order", () => {
  const client = source();
  const report = new NetworkReport("123456abcdef", "away");
  const stop = report.record(client);
  for (let tick = 1; tick <= 4100; tick++) {
    client.prediction.confirmed.tick = tick;
    client.prediction.corrected?.(tick < 6 ? 55 : 3);
  }
  stop();
  const result = report.export();
  expect(result.discardedEvents).toBe(6);
  expect(result.events).toHaveLength(4096);
  expect(result.events[0]?.tick).toBe(6);
  expect(result.events.at(-1)).toMatchObject({ event: "stop", tick: 4100 });
  expect(result.summary).toMatchObject({ corrections: 4095, peakCorrectionCm: 3 });
});
