import {
  createDuel,
  duelCheck,
  MAX_LEAD,
  packInput,
  stepDuel,
  unpackInput,
  type Duel,
  type Sample,
  type SeatInput,
  type Team,
  type Update,
} from "@table-tennis/game";

import type { Playback } from "./playback";

// Extrapolate held keys briefly. Never repeat a click, a flip or a mouse delta.
function continuation(last: Sample, age: number): SeatInput {
  const scale = Math.max(0, 1 - age / 12);
  return unpackInput([last[0] * scale, last[1] * scale, 0, 0, last[4] & 19]);
}

export class Prediction {
  playback?: Playback;
  confirmed = createDuel();
  live = createDuel();
  readonly side: Team;
  private pending: Sample[] = [];
  private remote: Sample = [0, 0, 0, 0, 1];
  private dirty = false;
  private edges = 0;
  corrections = 0;
  peak = 0;

  constructor(side: Team) {
    this.side = side;
  }

  get lead(): number {
    return this.pending.length;
  }

  reset(game: Duel): void {
    this.playback?.clear();
    this.edges = 0;
    if (!game.tick) {
      this.corrections = 0;
      this.peak = 0;
    }
    this.confirmed = game;
    this.live = structuredClone(game);
    this.pending.length = 0;
    this.remote = [0, 0, 0, 0, 1];
    this.dirty = false;
  }

  confirm(frame: Extract<Update, { type: "frame" }>): boolean {
    const { pairs, tick, check } = frame;
    if (tick !== this.confirmed.tick + pairs.length || pairs.length > this.lead)
      return false;
    for (const [a, b] of pairs) {
      this.remote = this.side === "home" ? b : a;
      const hits = stepDuel(this.confirmed, { home: unpackInput(a), away: unpackInput(b) });
      this.playback?.record(this.confirmed, hits);
    }
    this.pending.splice(0, pairs.length);
    this.dirty = true;
    return duelCheck(this.confirmed) === check;
  }

  private simulate(sample: Sample, age: number): void {
    const local = unpackInput(sample);
    const remote = continuation(this.remote, age);
    const hits = stepDuel(
      this.live,
      this.side === "home" ? { home: local, away: remote } : { home: remote, away: local },
    );
    this.playback?.record(this.live, hits);
  }

  // At most one rollback per display tick, even after a burst of packets.
  reconcile(): void {
    if (!this.dirty)
      return;
    const before = this.live.ball.position;
    this.live = structuredClone(this.confirmed);
    for (const [i, sample] of this.pending.entries())
      this.simulate(sample, i);
    const after = this.live.ball.position;
    const distance = Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z);
    if (distance > 0.01)
      this.corrections++;
    this.peak = Math.max(this.peak, distance);
    this.dirty = false;
  }

  play(input: SeatInput): { tick: number; sample: Sample } | undefined {
    this.reconcile();
    const sample = packInput(input);
    if (this.lead >= MAX_LEAD) {
      // Preserve button edges during backpressure. Accumulating mouse
      // travel into one tick here would turn a stall into a power shot.
      this.edges |= sample[4] & (4 | 8 | 32);
      return;
    }
    sample[4] |= this.edges;
    this.edges = 0;
    this.pending.push(sample);
    this.simulate(sample, this.lead - 1);
    return { tick: this.confirmed.tick + this.lead, sample };
  }
}
