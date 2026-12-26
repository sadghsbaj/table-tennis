import type { Command, Sample, SeatInput, Team, Update } from "@table-tennis/game";

import { Prediction } from "./prediction";

export interface Connection {
  room: string;
  side: Team;
  delay: number;
}

export class DuelClient {
  readonly prediction: Prediction;
  private socket: WebSocket;
  private epoch = 0;
  private active = false;
  private timer: number;
  private delay: number;
  private bytes = 0;
  private lastRate = performance.now();
  private previous = 0;
  private batch: Sample[] = [];
  private syncing = false;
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
    this.delay = config.delay / 2;
    const url = new URL("/lab/socket", location.origin);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("room", config.room);
    url.searchParams.set("side", config.side);
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.onopen = () => {
      this.ready(this.active);
      this.ping();
    };
    socket.onmessage = ({ data }) => {
      this.bytes += data.length;
      this.deliver(() => this.receive(JSON.parse(data)));
    };
    socket.onclose = (event) => {
      this.error = event.reason || "Disconnected";
      this.playing = this.connected = false;
      clearInterval(this.timer);
    };
    this.timer = self.setInterval(() => this.ping(), 1000);
  }

  private deliver(run: () => void): void {
    if (this.delay)
      setTimeout(
        () => {
          if (this.socket.readyState === WebSocket.OPEN)
            run();
        },
        this.delay,
      );
    else
      run();
  }

  private send(cmd: Command): void {
    if (this.socket.readyState !== WebSocket.OPEN)
      return;
    const data = JSON.stringify(cmd);
    this.bytes += data.length;
    this.deliver(() => this.socket.send(data));
  }

  private ping(): void {
    const time = performance.now();
    this.rate = this.bytes / (time - this.lastRate);
    this.bytes = 0;
    this.lastRate = time;
    this.send({ type: "ping", time, rtt: this.rtt });
  }

  private receive(message: Update): void {
    const now = performance.now();
    if (message.type === "pong") {
      this.rtt = Math.round(now - message.time);
      this.peer = message.peer;
      return;
    }
    if (message.type === "state") {
      this.epoch = message.epoch;
      this.connected = message.connected;
      this.playing = message.playing;
      this.prediction.reset(message.game);
      this.resets++;
      this.batch = [];
      this.syncing = false;
      this.previous = 0;
      return;
    }
    if (this.syncing || message.epoch !== this.epoch)
      return;
    if (this.previous)
      this.interval += (now - this.previous - this.interval) * 0.15;
    this.previous = now;
    if (!this.prediction.confirm(message)) {
      this.mismatches++;
      this.syncing = true;
      this.send({ type: "sync", epoch: this.epoch });
    }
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
    this.socket.close();
  }
}
