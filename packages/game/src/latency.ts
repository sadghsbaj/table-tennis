import { HybridPlayback, type PlaybackFrame as Frame } from "./hybrid";
import { partnerPose, planCounter, type Counter } from "./partner";
import { cloneBall } from "./state";
import { createTraining, stepTraining, type PartnerBody, type Training } from "./training";
import { SIMULATION_HZ, type Vector3 } from "./world";
import type { CourtContact } from "./bounce";
import type { PaddlePose } from "./paddle";
import type { PaddleSweep } from "./paddle-contact";

export interface LinkSettings {
  ping: number;
  jitter: number;
  loss: number;
  playback: "Raw" | "Smooth" | "Hybrid";
  outage: number;
}

export const DEFAULT_LINK: LinkSettings = {
  ping: 80,
  jitter: 0,
  loss: 0,
  outage: 0,
  playback: "Hybrid",
};

const MS = 1000 / SIMULATION_HZ;

// Each packet covers all outstanding ticks. A newer arrival repairs a gap
// without executing a swing twice. Both clients use the same path conditions.
class Link {
  private seed: number;
  private arrivals: { tick: number; due: number }[] = [];
  delivered = 0;
  lost = 0;

  constructor(seed: number) {
    this.seed = seed;
  }

  private random(): number {
    this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0;
    return this.seed / 4294967296;
  }

  send(tick: number, now: number, delay: number, settings: LinkSettings): void {
    // Stress both directions with a repeatable link outage every 3 s.
    const phase = now % (3 * SIMULATION_HZ);
    const blocked = phase >= 2 * SIMULATION_HZ &&
      phase < 2 * SIMULATION_HZ + Math.round(settings.outage / MS);
    if (blocked || this.random() * 100 < settings.loss) {
      this.lost++;
      return;
    }
    const jitter = (this.random() - 0.5) * settings.jitter;
    const due = now + Math.max(0, Math.round((delay + jitter) / MS));
    while (this.arrivals.length && (this.arrivals.at(-1)?.due ?? 0) >= due)
      this.arrivals.pop();
    this.arrivals.push({ tick, due });
  }

  receive(now: number): number {
    while (this.arrivals[0] && this.arrivals[0].due <= now)
      this.delivered = this.arrivals.shift()?.tick ?? this.delivered;
    return this.delivered;
  }
}

interface Sample {
  feet: Vector3;
  paddle: PaddleSweep;
  response?: Counter;
}

function copy(state: Training): Training {
  // Rally poses and counters are replaced, never edited in place.
  return {
    ...state,
    ball: cloneBall(state.ball),
    recovery: state.recovery && { ...state.recovery },
  };
}

function advance(state: Training, sample: Sample, body?: PartnerBody): Frame {
  if (sample.response && state.struck && !state.outcome)
    state.counter = sample.response;
  const hits = stepTraining(state, sample.paddle, body, true);
  return { state: copy(state), hits };
}

// A remote bot stands in for a second human. Only a delivered shot can
// start its wind-up. Its stroke is sent back through the same input queue.
function respond(frame: Frame, elapsed: number): Counter | undefined {
  const { state, hits } = frame;
  if (!state.struck || !hits.some((hit) => hit.kind === "paddle"))
    return;
  const counter = planCounter(state.ball, state.partner, state.age, state.returns, state.feed);
  if (!counter || counter.duration - elapsed < 8)
    return;
  return { ...counter, duration: counter.duration - elapsed };
}

function distance(a: Vector3, b: Vector3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

interface LinkStats {
  age: number;
  lost: number;
  buffer: number;
  anticipated: number;
  returns: number;
  corrections: number;
  peak: number;
  feet?: Vector3;
  blade?: Vector3;
  localFeet?: Vector3;
  localBlade?: Vector3;
}

export class LatencyRally {
  readonly settings: LinkSettings;
  private readonly up = new Link(12345);
  private readonly down = new Link(67890);
  private readonly hybrid?: HybridPlayback;
  private readonly server = createTraining();
  private readonly inputs = new Map<number, Sample>();
  private readonly confirmed = new Map<number, Frame>();
  // The unconfirmed suffix can be replayed after a late contact.
  private readonly history = new Map<number, Frame>();
  private response?: Counter;
  private tick = 0;
  private cursor = 0;
  private processed = 0;
  private received = 0;
  private presented = 0;
  private remote = createTraining();
  private previous = 0;
  private late: CourtContact[] = [];
  private corrections = 0;
  private peak = 0;
  private returns = 0;
  private receivedPose?: Sample;
  readonly local = createTraining();
  partnerAge = this.local.age;

  constructor(settings: LinkSettings) {
    this.settings = { ...settings };
    if (settings.playback === "Hybrid")
      this.hybrid = new HybridPlayback();
    this.history.set(0, { state: copy(this.local), hits: [] });
  }

  get stats(): LinkStats {
    return {
      age: Math.round((this.tick - this.received) * MS),
      buffer: Math.round((this.tick - this.cursor) * MS),
      anticipated: this.hybrid?.anticipated ?? 0,
      lost: this.up.lost + this.down.lost,
      returns: this.returns,
      corrections: this.corrections,
      peak: Math.round(100 * this.peak),
      localFeet: this.inputs.get(this.tick)?.feet ?? this.receivedPose?.feet,
      localBlade: this.inputs.get(this.tick)?.paddle.to.position ??
        this.receivedPose?.paddle.to.position,
      feet: this.receivedPose?.feet,
      blade: this.receivedPose?.paddle.to.position,
    };
  }

  private simulate(body?: PartnerBody): void {
    const { ping } = this.settings;
    const half = Math.round(ping / (2 * MS)) * MS;
    this.up.send(this.tick, this.tick, half, this.settings);
    const target = this.up.receive(this.tick);
    while (this.processed < target) {
      const sample = this.inputs.get(++this.processed);
      if (!sample)
        throw new Error("Missing input tick");
      this.confirmed.set(this.processed, advance(this.server, sample, body));
    }
    if (target > this.received)
      this.down.send(target, this.tick, ping - half, this.settings);
  }

  private accept(tick: number, frame: Frame): void {
    this.remote = frame.state;
    this.receivedPose = this.inputs.get(tick);
    this.inputs.delete(tick);
    this.confirmed.delete(tick);
    this.history.set(tick, frame);
    this.response = respond(frame, this.tick - tick) ?? this.response;
    for (const hit of frame.hits) {
      if (hit.kind === "paddle" && hit.point.z < 0)
        this.returns++;
      else if (hit.kind !== "body")
        continue;
      if (tick <= this.presented && !this.hybrid?.confirmed(tick, hit.kind))
        this.late.push(hit);
    }
  }

  private reconcile(): void {
    const target = this.down.receive(this.tick);
    if (target <= this.received)
      return;
    const predicted = this.history.get(target)?.state;
    const before = this.hybrid?.last ?? this.history.get(this.presented)?.state;
    while (this.received < target) {
      const frame = this.confirmed.get(++this.received);
      if (!frame)
        throw new Error("Missing server tick");
      this.accept(this.received, frame);
    }
    if (
      predicted &&
      predicted.feed === this.remote.feed &&
      predicted.struck === this.remote.struck &&
      predicted.outcome === this.remote.outcome &&
      distance(predicted.ball.position, this.remote.ball.position) < 1e-8
    )
      return;
    // Predict our own hits and free flight up to now. Never use a future
    // opponent swing for a collision before the server confirms the contact.
    Object.assign(this.local, copy(this.remote), { counter: undefined });
    for (let i = target + 1; i <= this.tick; i++) {
      const sample = this.inputs.get(i);
      if (sample)
        this.history.set(i, advance(this.local, { feet: sample.feet, paddle: sample.paddle }));
    }
    const after = this.history.get(this.presented)?.state;
    if (!before || !after || before.feed !== after.feed)
      return;
    const error = distance(before.ball.position, after.ball.position);
    if (error > 0.01) {
      this.hybrid?.correct(before.ball.position, after.ball.position);
      this.corrections++;
      this.peak = Math.max(this.peak, error);
    }
  }

  private playback(): number {
    this.previous = this.cursor;
    if (this.hybrid) {
      this.cursor = Math.min(
        this.tick,
        this.cursor + this.hybrid.rate(this.tick - this.received, this.tick - 1 - this.cursor),
      );
      return Math.ceil(this.cursor);
    }
    const frame = this.history.get(this.presented);
    const { ping, jitter, playback } = this.settings;
    // Spend the delay on the far half of the flight. Catch up before
    // reaching the local rubber. Never slow input or change ball physics.
    const z = frame?.state.ball.position.z ?? 1;
    const away = Math.min(1, Math.max(0, (0.83 - z) / 1.58));
    const buffer = playback === "Smooth" ? Math.round((ping + jitter) / MS) : 0;
    const exchanging = frame &&
      (frame.state.struck || frame.state.returns > 0) &&
      frame.state.age >= 0;
    const delay = exchanging ? away * buffer : 0;
    this.cursor += Math.min(1.55, Math.max(0.52, this.tick - delay - this.cursor));
    return Math.ceil(this.cursor);
  }

  step(
    paddle: PaddleSweep,
    feet: Vector3,
    body: PartnerBody | undefined,
    show: (frame: Frame) => void,
  ): void {
    this.tick++;
    const sample = { feet: { ...feet }, paddle };
    this.inputs.set(this.tick, { ...sample, response: this.response });
    this.response = undefined;
    this.history.set(this.tick, advance(this.local, sample));
    this.simulate(body);
    this.reconcile();
    const target = this.playback();
    while (this.presented < target) {
      const frame = this.history.get(++this.presented);
      if (!frame)
        throw new Error("Missing presentation tick");
      this.present(frame, show, body);
    }
    for (const i of this.history.keys()) {
      if (i >= Math.min(this.received, this.presented) - 4)
        break;
      this.history.delete(i);
    }
  }

  private present(frame: Frame, show: (frame: Frame) => void, body?: PartnerBody): void {
    const pending = this.presented > this.received;
    const { state, hits } = this.hybrid?.present(
      frame,
      this.remote,
      this.presented,
      pending,
      body,
    ) ??
      frame;
    // The opening toss is scripted on both sides. Don't rewind it when
    // switching to delayed remote poses. Only publish confirmed results.
    const sameFeed = this.remote.feed === state.feed;
    const peer = !this.hybrid && pending && sameFeed && this.remote.counter ? this.remote : state;
    const outcome = pending ? sameFeed ? this.remote.outcome : undefined : state.outcome;
    this.partnerAge = peer.age;
    show({ state: { ...state, partner: peer.partner, counter: peer.counter, outcome }, hits });
  }

  // The playback clock can cross two tick boundaries in one frame.
  // Sample the continuous stroke at ball time instead of clamping the blend.
  partnerAt(age: number): PaddlePose | undefined {
    if (this.hybrid?.last?.counter)
      return partnerPose(this.hybrid.last.counter, age);
  }

  lateImpacts(): CourtContact[] {
    return this.late.splice(0);
  }

  // Relative to the last pair of samples. A fast catch-up can cross two
  // ticks in a frame, so the flight interpolator may need an older sample.
  time(alpha: number): number {
    return this.previous + (this.cursor - this.previous) * alpha - this.presented + 1;
  }
}
