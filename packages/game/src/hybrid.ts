import { partnerPose, type Counter } from "./partner";
import { cloneBall } from "./state";
import { stepTraining, type PartnerBody, type Training } from "./training";
import { subtract } from "./vector";
import type { CourtContact } from "./bounce";
import type { Vector3 } from "./world";

export interface PlaybackFrame {
  state: Training;
  hits: CourtContact[];
}

function ease(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

// Only the presentation clock and its copy of the flight can see a forecast.
// Inputs, contact assistance and the server continue on the original timeline.
export class HybridPlayback {
  private envelope = 0;
  private budget = 0;
  private projection?: Training;
  private stroke?: Counter;
  private windup?: Counter;
  private feed = 0;
  private offset?: Vector3;
  private remaining = 0;
  private predictedPaddle = -1;
  private predictedBody = -1;
  last?: Training;
  anticipated = 0;

  // Fast attack, slow release. A single missing update must not jerk the
  // clock backwards, and an isolated spike should not cost an entire rally.
  rate(age: number, lag: number): number {
    this.envelope = Math.max(age, this.envelope * 0.989);
    // Average the recent high-water mark to avoid speed changes on every
    // dropped packet. At 120 Hz the maximum buffer is roughly 58 ms.
    const target = Math.min(7, Math.max(0, (this.envelope - 4) * 0.32));
    this.budget += (target - this.budget) * 0.065;
    const state = this.last;
    if (!state || state.age < 0)
      return 1 + Math.min(lag, 0.25);
    const z = state.ball.position.z;
    const inPlay = !state.outcome && (state.struck || state.returns > 0);
    const weight = inPlay ? ease((0.94 - z) / 1.77) : 0;
    const change = lag - weight * this.budget;
    return 1 + Math.max(-0.2, Math.min(0.25, change));
  }

  confirmed(tick: number, hit: "body" | "paddle"): boolean {
    if (hit === "body")
      return tick === this.predictedBody;
    if (tick !== this.predictedPaddle)
      return false;
    this.anticipated++;
    return true;
  }

  correct(from: Vector3, to: Vector3): void {
    this.projection = undefined;
    this.offset = subtract(from, to);
    this.remaining = 9;
  }

  // A stroke arrives as a timestamped path. Keep the impact at its true
  // time, but start the visible preparation from the last seen pose.
  private observe(counter: Counter, age: number): void {
    if (this.stroke === counter)
      return;
    this.stroke = counter;
    this.projection = undefined;
    const duration = Math.min(counter.duration, Math.max(1, counter.at - age + 10));
    this.windup = { ...counter, duration, start: this.last?.partner ?? counter.start };
  }

  private predict(
    frame: PlaybackFrame,
    remote: Training,
    tick: number,
    body?: PartnerBody,
  ): PlaybackFrame {
    const { state } = frame;
    if (!remote.counter || remote.feed !== state.feed || state.age <= remote.age)
      return frame;
    this.observe(remote.counter, state.age);
    if (!remote.struck || remote.outcome || !state.struck)
      return frame;
    // Start at the most recently delivered sample, never the queued server
    // state. Step through the collision instead of guessing an exit speed.
    if (!this.projection || this.projection.age < remote.age)
      this.projection = { ...remote, ball: cloneBall(remote.ball) };
    const flight = this.projection;
    let hits: CourtContact[] = [];
    while (flight.age < state.age) {
      hits = stepTraining(flight, undefined, body, true);
      if (flight.feed !== state.feed)
        return frame;
    }
    if (hits.some((hit) => hit.kind === "paddle"))
      this.predictedPaddle = tick;
    if (hits.some((hit) => hit.kind === "body"))
      this.predictedBody = tick;
    return { state: { ...flight, ball: cloneBall(flight.ball) }, hits };
  }

  private settle(frame: PlaybackFrame): PlaybackFrame {
    const { state, hits } = frame;
    const { position } = state.ball;
    // A real bounce or the approach to the local player always ends easing.
    if (!this.offset || !this.remaining || position.z >= 0.45 || hits.length) {
      this.remaining = 0;
      return frame;
    }
    const weight = ease(--this.remaining / 9) * ease((0.45 - position.z) / 0.6);
    const ball = cloneBall(state.ball);
    ball.position.x += this.offset.x * weight;
    ball.position.y += this.offset.y * weight;
    ball.position.z += this.offset.z * weight;
    return { state: { ...state, ball }, hits };
  }

  present(
    frame: PlaybackFrame,
    remote: Training,
    tick: number,
    pending: boolean,
    body?: PartnerBody,
  ): PlaybackFrame {
    if (this.feed !== frame.state.feed) {
      this.feed = frame.state.feed;
      this.projection = this.windup = this.stroke = undefined;
      this.remaining = 0;
    }
    const next = pending ? this.predict(frame, remote, tick, body) : frame;
    const { state, hits } = next;
    const confirmed = pending ? remote.feed === state.feed ? remote : undefined : frame.state;
    const counter = confirmed?.counter;
    const visible = counter === this.stroke ? this.windup : counter;
    const partner = visible ? partnerPose(visible, state.age) : state.partner;
    this.last = {
      ...state,
      counter: visible,
      partner,
      decision: confirmed?.decision,
      outcome: confirmed?.outcome,
      restartAt: confirmed?.restartAt ?? 0,
    };
    return this.settle({ state: this.last, hits });
  }
}
