import type { Command, Sample, SeatInput, Update } from "@table-tennis/game";

import { Prediction } from "./prediction";
import { DuelSocket, type Connection } from "./socket";

export type NetworkEvent = "pong" | "gap" | "state" | "point" | "disconnect" | "resync";

export class DuelClient {
  readonly prediction: Prediction;
  readonly socket: DuelSocket;
  private epoch = 0;
  private active = false;
  private timer: number;
  readonly pings: number[] = [];
  observed?: (event: NetworkEvent, gapMs?: number) => void;
  lastFrame = 0;
  lastPong = 0;
  gap = 0;
  p95 = 0;
  private lastRate = performance.now();
  private batch: Sample[] = [];
  private syncing = false;
  changed?: () => void;
  connected = false;
  playing = false;
  error = "";
  resets = 0;
  mismatches = 0;
  rtt = 0;
  peer = 0;
  rate = 0;
  interval = 0;

  constructor(config: Connection) {
    this.prediction = new Prediction(config.side);
    this.socket = new DuelSocket(
      config,
      {
        open: () => {
          this.ready(this.active);
          this.ping();
        },
        close: (error) => {
          this.error = error;
          this.playing = this.connected = false;
          this.lastPong = 0;
          this.pings.length = 0;
          this.observed?.("disconnect");
          this.changed?.();
        },
        receive: (message) => this.receive(message),
      },
    );
    this.timer = self.setInterval(() => this.ping(), 650);
  }

  private send(cmd: Command): void {
    this.socket.send(JSON.stringify(cmd), cmd.type === "input");
  }

  private ping(): void {
    const time = performance.now();
    this.socket.check(time);
    this.rate = this.socket.bytes / Math.max(1, time - this.lastRate);
    this.socket.bytes = 0;
    this.lastRate = time;
    this.send({ type: "ping", time, rtt: this.rtt });
  }

  private pong(message: Extract<Update, { type: "pong" }>, now: number): void {
    this.lastPong = now;
    this.rtt = Math.round(now - message.time);
    this.peer = message.peer;
    this.pings.push(this.rtt);
    if (this.pings.length > 60)
      this.pings.shift();
    const rank = Math.ceil(0.95 * this.pings.length) - 1;
    this.p95 = [...this.pings].sort((a, b) => a - b)[rank] ?? 0;
    if (this.playing)
      this.observed?.("pong");
  }

  private receive(message: Update): void {
    const now = performance.now();
    if (message.type === "pong")
      return this.pong(message, now);
    if (message.type === "state") {
      this.error = "";
      if (!message.game.tick)
        this.gap = 0;
      this.epoch = message.epoch;
      this.connected = message.connected;
      this.playing = message.playing;
      this.prediction.reset(message.game);
      this.resets++;
      this.changed?.();
      this.batch = [];
      this.syncing = false;
      this.lastFrame = 0;
      this.observed?.("state");
      return;
    }
    if (this.syncing || message.epoch !== this.epoch)
      return;
    const gap = this.lastFrame ? now - this.lastFrame : 0;
    if (this.lastFrame) {
      this.interval += (gap - this.interval) * 0.15;
      this.gap = Math.max(this.gap, Math.round(gap));
    }
    this.lastFrame = now;
    const previous = this.prediction.confirmed.match;
    if (!this.prediction.confirm(message)) {
      this.mismatches++;
      this.observed?.("resync");
      this.syncing = true;
      this.send({ type: "sync", epoch: this.epoch });
    } else if (previous !== this.prediction.confirmed.match) {
      this.observed?.("point");
      this.changed?.();
    }
    if (gap >= 100)
      this.observed?.("gap", Math.round(gap));
  }

  ready(active: boolean): void {
    this.active = active;
    this.send({ type: "ready", active });
  }

  restart(): void {
    this.send({ type: "reset", epoch: this.epoch });
  }

  step(input: SeatInput): void {
    if (!this.playing || !this.active || this.syncing)
      return;
    const next = this.prediction.play(input);
    if (!next)
      return;
    this.batch.push(next.sample);
    if (this.batch.length === 2) {
      this.send({ type: "input", epoch: this.epoch, tick: next.tick - 1, samples: this.batch });
      this.batch = [];
    }
  }

  dispose(): void {
    clearInterval(this.timer);
    this.socket.dispose();
  }
}
