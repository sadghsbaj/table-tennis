import {
  createDuel,
  DuelOpponent,
  duelView,
  SIMULATION_HZ,
  type Sample,
  type Team,
  type Update,
} from "@table-tennis/game";
import { expect, test } from "vitest";

import { Room } from "../../../server/src/room";

import { Channel, linkFor, type Profile } from "./link";
import { Playback } from "./playback";
import { Prediction } from "./prediction";

// Both seats use their own clock and input stream. Only the room can see
// both inputs at once. Run in simulated time to hit the same stalls in CI.
class Seat {
  readonly prediction: Prediction;
  private opponent = new DuelOpponent();
  private view: ReturnType<typeof createDuel>;
  private playback: Playback;
  private upstream: Channel;
  private downstream: Channel;
  private batch: Sample[] = [];
  private packets: { due: number; deliver: () => void }[] = [];
  private frames: { due: number; deliver: () => void }[] = [];
  private fraction = 0;
  private epoch = 0;
  private start = 0;
  now = 0;
  peak = 0;
  jump = 0;
  near = 0;
  step = 0;
  strokes = 0;
  speed = 0;

  constructor(room: Room, side: Team, profile: Profile) {
    const peer = side === "away";
    this.view = createDuel(peer ? "home" : "away");
    this.prediction = new Prediction(side);
    this.playback = new Playback(side);
    this.prediction.playback = this.playback;
    const link = linkFor(profile, 0, peer);
    this.upstream = new Channel(link, peer ? 2 : 0);
    this.downstream = new Channel(link, peer ? 3 : 1);
    room.join(side, (message) => this.receive(message));
    room.receive(side, { type: "ready", active: true });
  }

  private receive(message: Update): void {
    if (message.type === "state" && message.playing) {
      this.start = this.downstream.schedule(0, false);
      this.epoch = message.epoch;
      this.prediction.reset(structuredClone(message.game));
    }
    if (message.type === "frame")
      this.frames.push({
        due: this.downstream.schedule(this.now, true),
        deliver: () => {
          if (!this.prediction.confirm(message))
            throw new Error("Divergence at " + message.tick);
        },
      });
  }

  deliver(time: number): void {
    this.now = time;
    for (const queue of [this.frames, this.packets])
      while (queue[0] && queue[0].due <= time)
        queue.shift()?.deliver();
  }

  play(room: Room): void {
    if (this.now < this.start)
      return;
    const client = this.prediction;
    this.fraction += client.pace;
    if (this.fraction < 1)
      return;
    this.fraction--;
    client.reconcile();
    const input = this.opponent.sample(client.live, client.side, client.confirmed);
    if (client.live.service.phase === "live" && input.paddle.forward >= 10)
      input.paddle.forward = 58;
    const next = client.play(input);
    if (!next)
      throw new Error("Prediction saturated");
    this.batch.push(next.sample);
    if (this.batch.length === 2) {
      const samples = this.batch;
      this.batch = [];
      this.packets.push({
        due: this.upstream.schedule(this.now, true),
        deliver: () => {
          const cmd = { type: "input" as const, epoch: this.epoch, tick: next.tick - 1, samples };
          if (!room.receive(client.side, cmd))
            throw new Error("Rejected input");
        },
      });
    }
    this.measure();
  }

  private measure(): void {
    const { view, prediction } = this;
    const last = view.ball.position;
    const foot = view.away.player.position;
    const frame = duelView(prediction.live, prediction.side);
    Object.assign(view, frame);
    const hits = this.playback.present(view, prediction.lead);
    this.strokes += hits.filter((hit) => hit.kind === "paddle").length;
    const p = view.ball.position;
    const q = frame.ball.position;
    const next = view.away.player.position;
    this.peak = Math.max(this.peak, prediction.lead);
    this.speed = Math.max(this.speed, Math.abs(view.ball.velocity.z));
    this.jump = Math.max(this.jump, Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z));
    this.step = Math.max(this.step, Math.hypot(next.x - foot.x, next.z - foot.z));
    if (q.z > 0.96 && frame.ball.velocity.z > 0)
      this.near = Math.max(this.near, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z));
  }
}

test.each(
  ["split", "reverse", "jitter", "stalls"] as const,
)("fast returns under %s stay aligned at both ends", (profile) => {
  const room = new Room();
  const a = new Seat(room, "home", profile);
  const b = new Seat(room, "away", profile);
  const start = performance.now();
  for (let i = 0; i < 2400; i++) {
    const ms = i * 1000 / SIMULATION_HZ;
    a.deliver(ms);
    b.deliver(ms);
    if (i % 2 === 0)
      room.advance(start + ms);
    // One browser loses eight ticks of production every five seconds.
    if (i % 600 >= 8)
      a.play(room);
    b.play(room);
  }
  a.deliver(Infinity);
  b.deliver(Infinity);
  expect(a.prediction.confirmed).toEqual(b.prediction.confirmed);
  for (const seat of [a, b]) {
    expect(seat.strokes).toBeGreaterThan(20);
    expect(seat.speed).toBeGreaterThan(6);
    expect(seat.peak).toBeLessThan(35);
    expect(seat.step).toBeLessThan(0.03);
    expect(seat.jump).toBeLessThan(0.17);
    expect(seat.near).toBeLessThan(0.001);
  }
});
