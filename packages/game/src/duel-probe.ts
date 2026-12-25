import { createDuel, stepDuel, type Duel, type DuelInputs, type SeatInput } from "./duel";
import { intercept } from "./partner";
import { READY_DEPTH } from "./state";
import { turnBall } from "./team-body";
import { SIMULATION_HZ, TABLE, type Vector3 } from "./world";
import type { CourtContact } from "./bounce";
import type { Team } from "./paddle-contact";
import type { BallState } from "./state";

const MS = 1000 / SIMULATION_HZ;
// Aim near the end line, stepping in for a short bounce. The feet stay
// behind the planned contact while the hand comes through the ball.
const REACTION = Math.round(0.125 * SIMULATION_HZ);
const CONTACT = 1.35;
const STANCE_GAP = 0.42;
const SWING_LEAD = 0.2;

function contactPoint(ball: BallState, serve: boolean): Vector3 | undefined {
  // Read serve pace after the first bounce. Give a deep, fast serve room
  // to rise off the second bounce. Step into a soft one before it drops.
  const depth = serve
    ? Math.max(1.25, Math.min(1.55, CONTACT + 0.3 * (-ball.velocity.z - 4.5)))
    : CONTACT;
  const shot = intercept(ball, 0.88, depth)?.ball;
  // The grip limits how low the hand can reach over the table. If the
  // ball is already falling below that height, meet it nearer its peak.
  if (!shot || shot.position.y < TABLE.height + 0.16 && shot.velocity.y < 0)
    return intercept(ball, 0.84, 1.18)?.ball.position ?? shot?.position;
  return shot.position;
}

// Scripted mouse and footwork for a solo test. No stroke plan enters the
// simulation. The same driver can sit at either end of the table.
export class DuelOpponent {
  private target?: { x: number; depth: number; reactAt: number };

  private read(game: Duel, side: Team): void {
    const { service, struck, phase, ball, outcome } = game;
    const incoming = side === "away" ? struck : !struck;
    const reading = service.phase === "second" || service.phase === "live";
    if (!incoming || !reading || outcome) {
      this.target = undefined;
      return;
    }
    if (!this.target && phase === "waiting") {
      const incomingBall = side === "away" ? ball : turnBall(ball);
      const point = contactPoint(incomingBall, service.phase === "second");
      this.target = {
        reactAt: game.tick + REACTION,
        x: point ? -point.x : 0,
        depth: point ? -point.z : CONTACT,
      };
    }
  }

  private approach(game: Duel): { depth: number; x: number; drive: boolean } {
    if (!this.target || game.tick < this.target.reactAt)
      return { x: 0, depth: CONTACT, drive: false };
    const { x, depth } = this.target;
    const drive = game.phase === "open" && Math.abs(game.ball.position.z) > depth - SWING_LEAD;
    return { x, depth, drive };
  }

  private serving(game: Duel, side: Team): boolean {
    return game.service.seat === game[side].id && !game.outcome;
  }

  sample(game: Duel, side: Team): SeatInput {
    this.read(game, side);
    const { age, service, outcome } = game;
    const self = game[side];
    const serves = this.serving(game, side);
    const toss = serves && service.phase === "ready" && age >= 60;
    const swipe = serves && service.phase === "toss" && age >= 82 && age < 90;
    const approach = this.approach(game);
    const offset = approach.x - self.player.position.x;
    const ready = age < 92 || outcome;
    const depth = ready ? READY_DEPTH : approach.depth + STANCE_GAP;
    const forward = Math.max(-1, Math.min(1, (self.player.position.z - depth) * 12));
    const arm = Math.max(-0.15, Math.min(0.15, offset - self.player.velocity.x * 0.065));
    const aim = self.hand.paddle.target;
    return {
      movement: { right: Math.max(-1, Math.min(1, offset * 7)), forward },
      paddle: {
        right: swipe ? 1.1 * Math.sin(game.feed) : (arm - aim.x) * 92,
        forward: swipe ? 21 : approach.drive ? 58 : (aim.z + (ready ? 0.33 : 0.29)) * 120,
      },
      primary: { pressed: toss, held: toss, released: serves && age === 61 },
      block: true,
      manual: false,
    };
  }
}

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
    const hits = stepDuel(this.live, inputs);
    const tick = this.live.tick;
    this.expected.set(tick, signature(this.live, hits));
    this.home.send(tick, inputs.home, this.profile);
    this.away.send(tick, inputs.away, this.profile);
    this.deliver(tick);
    this.peak = Math.max(this.peak, this.lag);
    this.drainWinner();
    return hits;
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
