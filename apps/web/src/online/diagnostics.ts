import { SIMULATION_HZ, type Team } from "@table-tennis/game";

import type { DuelClient, NetworkEvent } from "./client";

type Source = Pick<
  DuelClient,
  "playing"
    | "connected"
    | "lastFrame"
    | "lastPong"
    | "pings"
    | "rtt"
    | "peer"
    | "p95"
    | "gap"
    | "prediction"
    | "mismatches"
    | "observed"
>
& { socket: { reconnects: number } };

type Reason = NetworkEvent | "start" | "stop" | "correction";

function rounded(value: number): number {
  return Math.round(value * 10) / 10;
}

// Mean absolute difference between consecutive round trips. Do not infer
// packet loss or one-way latency from the ordered WebSocket stream.
function jitter(pings: number[]): number | null {
  if (pings.length < 2)
    return null;
  let change = 0;
  const start = Math.max(1, pings.length - 12);
  for (let i = start; i < pings.length; i++)
    change += Math.abs((pings[i] ?? 0) - (pings[i - 1] ?? 0));
  return rounded(change / (pings.length - start));
}

interface Snapshot {
  tick: number;
  home: number;
  away: number;
  connected: boolean;
  playing: boolean;
  pingMs: number | null;
  peerPingMs: number | null;
  jitterMs: number | null;
  p95Ms: number | null;
  poseDelayMs: number | null;
  leadTicks: number;
  frameAgeMs: number;
  maxGapMs: number;
  corrections: number;
  maxCorrectionCm: number;
  mismatches: number;
  reconnects: number;
}

export function networkSnapshot(client: Source, now = performance.now()): Snapshot {
  const { prediction, connected, playing } = client;
  const { match, tick } = prediction.confirmed;
  const fresh = client.lastPong > 0 && now - client.lastPong < 2500;
  const age = playing && client.lastFrame ? Math.round(now - client.lastFrame) : 0;
  return {
    tick,
    home: match.player,
    away: match.bot,
    connected,
    playing,
    pingMs: fresh ? client.rtt : null,
    peerPingMs: connected && fresh && client.peer > 0 ? client.peer : null,
    jitterMs: fresh ? jitter(client.pings) : null,
    p95Ms: fresh ? client.p95 : null,
    poseDelayMs: playing ? prediction.playback?.opponentDelayMs ?? null : null,
    leadTicks: prediction.lead,
    frameAgeMs: age,
    maxGapMs: client.gap,
    corrections: prediction.corrections,
    maxCorrectionCm: rounded(prediction.peak * 100),
    mismatches: client.mismatches,
    reconnects: client.socket.reconnects,
  };
}

export function quality(data: Snapshot): string {
  if (!data.playing && (data.connected || data.pingMs !== null))
    return "Waiting";
  if (!data.connected)
    return "Offline";
  if (data.frameAgeMs >= 250)
    return "Stalled";
  if (data.pingMs === null || data.jitterMs === null)
    return "Measuring";
  if (data.pingMs >= 150 || data.jitterMs >= 40)
    return "Slow";
  if (data.pingMs >= 80 || data.jitterMs >= 15 || data.frameAgeMs >= 100)
    return "Variable";
  return "Stable";
}

interface Sample extends Snapshot {
  elapsedMs: number;
  event: Reason;
  gapMs?: number;
  correctionCm?: number;
}

const capacity = 4096;

interface Report {
  format: string;
  match: string;
  side: Team;
  ticksPerSecond: number;
  discardedEvents: number;
  summary: {
    probes: number;
    medianMs: number | null;
    p95Ms: number | null;
    maxPingMs: number | null;
    meanJitterMs: number | null;
    p95PoseDelayMs: number | null;
    corrections: number;
    peakCorrectionCm: number;
    stalls: number;
    longestStallMs: number | null;
    resyncs: number;
    disconnects: number;
  };
  events: Sample[];
}

function percentile95(values: number[]): number | null {
  return values[Math.ceil(values.length * .95) - 1] ?? null;
}

// Keep one bounded trace in memory. Only the random match label and seat
// identify a series. Never retain the socket, ticket, identity or raw inputs.
export class NetworkReport {
  readonly id: string;
  readonly side: Team;
  private start = performance.now();
  private events: Sample[] = [];
  private total = 0;

  constructor(id: string, side: Team) {
    this.id = id;
    this.side = side;
  }

  private capture(client: Source, event: Reason, gapMs?: number, correctionCm?: number): void {
    const now = performance.now();
    this.events[this.total++ % capacity] = {
      elapsedMs: Math.round(now - this.start),
      event,
      ...networkSnapshot(client, now),
      gapMs,
      correctionCm,
    };
  }

  record(client: Source): () => void {
    this.capture(client, "start");
    client.observed = (event, gap) => this.capture(client, event, gap);
    client.prediction.corrected = (cm) =>
      this.capture(client, "correction", undefined, rounded(cm));
    return () => {
      client.observed = undefined;
      client.prediction.corrected = undefined;
      this.capture(client, "stop");
    };
  }

  export(): Report {
    const offset = this.total % capacity;
    const events = this.total > capacity
      ? this.events.slice(offset).concat(this.events.slice(0, offset))
      : this.events.slice();
    const probes = events.filter((e) => e.event === "pong");
    const pings = probes.flatMap((e) => e.pingMs ?? []).sort((a, b) => a - b);
    const jitters = probes.flatMap((e) => e.jitterMs ?? []);
    const delays = probes.flatMap((e) => e.poseDelayMs ?? []).sort((a, b) => a - b);
    const stalls = events.flatMap((e) => e.gapMs ?? []);
    const p95Ms = percentile95(pings);
    const middle = Math.floor(pings.length / 2);
    const low = pings[Math.floor((pings.length - 1) / 2)];
    const high = pings[middle];
    return {
      format: "table-tennis-network-v1",
      match: this.id,
      side: this.side,
      ticksPerSecond: SIMULATION_HZ,
      discardedEvents: this.total - events.length,
      summary: {
        probes: pings.length,
        medianMs: low === undefined || high === undefined ? null : (low + high) / 2,
        p95Ms,
        maxPingMs: pings.at(-1) ?? null,
        meanJitterMs: jitters.length
          ? rounded(jitters.reduce((a, b) => a + b) / jitters.length)
          : null,
        p95PoseDelayMs: percentile95(delays),
        corrections: events.filter((e) => e.event === "correction").length,
        peakCorrectionCm: Math.max(0, ...events.map((e) => e.correctionCm ?? 0)),
        stalls: stalls.length,
        longestStallMs: stalls.length ? Math.max(...stalls) : null,
        resyncs: events.filter((e) => e.event === "resync").length,
        disconnects: events.filter((e) => e.event === "disconnect").length,
      },
      events,
    };
  }

  download(): void {
    const blob = new Blob([JSON.stringify(this.export())], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "table-tennis-" + this.id + "-" + this.side + ".json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
}
