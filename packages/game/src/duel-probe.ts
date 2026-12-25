import { createDuel, stepDuel, type Duel, type DuelInputs, type SeatInput } from "./duel";
import { SIMULATION_HZ } from "./world";
import type { CourtContact } from "./bounce";
import type { Team } from "./paddle-contact";

const MS = 1000 / SIMULATION_HZ;

export const DUEL_PROFILES = {
  Direct: { home: 0, away: 0, jitter: 0, stall: 0 },
  Mixed: { home: 20, away: 45, jitter: 10, stall: 0 },
  Stress: { home: 40, away: 100, jitter: 30, stall: 150 },
};

export type DuelProfile = keyof typeof DUEL_PROFILES;

interface Packet {
  tick: number;
  input: SeatInput;
  due: number;
}

// Reliable, ordered delivery. A stall holds all following samples on this
// link. The other player can continue to send while the authority waits.
class Uplink {
  private readonly queue: Packet[] = [];
  private seed: number;
  private readonly side: Team;

  constructor(side: Team) {
    this.side = side;
    this.seed = side === "home" ? 387 : 1837;
  }

  send(tick: number, input: SeatInput, profile: DuelProfile): void {
    const link = DUEL_PROFILES[profile];
    this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0;
    const jitter = (this.seed / 2147483648 - 1) * link.jitter;
    const burst = tick % (3 * SIMULATION_HZ) === (this.side === "home" ? 120 : 240);
    const delay = link[this.side] + jitter + (burst ? link.stall : 0);
    this.queue.push({
      tick,
      due: tick + Math.round(delay / MS),
      input: {
        ...input,
        movement: { ...input.movement },
        paddle: { ...input.paddle },
        primary: { ...input.primary },
      },
    });
  }

  ready(now: number): boolean {
    return !!this.queue[0] && this.queue[0].due <= now;
  }

  take(tick: number): SeatInput {
    const next = this.queue.shift();
    if (next?.tick !== tick)
      throw new Error("Missing duel input");
    return next.input;
  }
}

// Compare equal simulation ticks. A delayed frame is not itself a desync.
function signature(game: Duel, hits: CourtContact[]): string {
  return JSON.stringify([
    game.tick,
    game.feed,
    game.phase,
    game.struck,
    game.service.seat,
    game.service.phase,
    game.outcome,
    game.match,
    game.ball,
    game.home.player.position,
    game.away.player.position,
    game.home.hand.blade,
    game.away.hand.blade,
    hits,
  ]);
}

export class DuelProbe {
  readonly live: Duel;
  readonly replay: Duel;
  readonly profile: DuelProfile;
  readonly blue = { landed: 0, out: 0, short: 0, missed: 0 };
  private readonly home = new Uplink("home");
  private readonly away = new Uplink("away");
  private processed = 0;
  private readonly expected = new Map<number, string>();
  mismatches = 0;
  peak = 0;

  constructor(profile: DuelProfile, first: Team = "away") {
    this.profile = profile;
    this.live = createDuel(first);
    this.replay = createDuel(first);
  }

  get lag(): number {
    return Math.round((this.live.tick - this.replay.tick) * MS);
  }

  step(inputs: DuelInputs): CourtContact[] {
    if (this.live.match.winner)
      return [];
    const returns = this.live.returns;
    const hits = stepDuel(this.live, inputs);
    this.trackBlue(returns);
    const tick = this.live.tick;
    this.expected.set(tick, signature(this.live, hits));
    this.home.send(tick, inputs.home, this.profile);
    this.away.send(tick, inputs.away, this.profile);
    this.deliver(tick);
    this.peak = Math.max(this.peak, this.lag);
    this.drainWinner();
    return hits;
  }

  // Count each receive once, independently of the replay and point winner.
  // A return is in as soon as it lands, even if the player then misses.
  private trackBlue(previous: number): void {
    const { age, decision, lastHit, outcome, phase, returns, struck } = this.live;
    if (returns > previous && lastHit === "away:1")
      this.blue.landed++;
    if (decision?.at !== age)
      return;
    if (struck && phase === "open")
      this.blue.missed++;
    if (lastHit !== "away:1" || phase !== "waiting")
      return;
    if (outcome === "Too short")
      this.blue.short++;
    else if (outcome !== "Obstruction")
      this.blue.out++;
  }

  private drainWinner(): void {
    if (this.live.match.winner)
      this.deliver(Infinity);
  }

  private deliver(now: number): void {
    while (this.home.ready(now) && this.away.ready(now)) {
      const tick = ++this.processed;
      const hits = stepDuel(
        this.replay,
        { home: this.home.take(tick), away: this.away.take(tick) },
      );
      if (this.expected.get(tick) !== signature(this.replay, hits))
        this.mismatches++;
      this.expected.delete(tick);
    }
  }
}
