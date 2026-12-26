import {
  MAX_LEAD,
  SIMULATION_HZ,
  turnBall,
  turnContact,
  type BallState,
  type CourtContact,
  type Duel,
  type PaddlePose,
  type Team,
} from "@table-tennis/game";

interface Frame {
  ball: BallState;
  remote: PaddlePose;
  feet: Position;
  phase: Duel["service"]["phase"];
  at: number;
  age: number;
  hits: CourtContact[];
  feed: number;
}

function between(a: number, b: number, t: number): number {
  return a + t * (b - a);
}

type Position = BallState["position"];

function position(a: Position, b: Position, t: number): Position {
  return { x: between(a.x, b.x, t), y: between(a.y, b.y, t), z: between(a.z, b.z, t) };
}

// Keep the far blade and ball on one timeline. Build a small buffer on
// the way out and spend it on the return, leaving our own hand at now.
export class Playback {
  private frames = new Map<number, Frame>();
  private cursor = 0;
  private buffer = 0;
  private opponent = 0;
  remoteAge = 0;
  private feed = -1;
  private side: Team;
  private latest = 0;

  constructor(side: Team) {
    this.side = side;
  }

  // Simulation time between the local hand and the rendered remote pose.
  get opponentDelayMs(): number {
    return Math.round(Math.max(0, this.latest - this.opponent) * 1000 / SIMULATION_HZ);
  }

  clear(): void {
    this.frames.clear();
    this.remoteAge = 0;
    this.feed = -1;
    this.buffer = 0;
    this.latest = 0;
  }

  record(game: Duel, hits: CourtContact[]): void {
    const { tick, feed, ball } = game;
    const remote = this.side === "home" ? game.away : game.home;
    this.frames.set(
      tick,
      {
        feed,
        hits,
        remote: remote.hand.blade,
        feet: { ...remote.player.position },
        phase: game.service.phase,
        at: game.service.at,
        age: game.age,
        ball: {
          position: { ...ball.position },
          velocity: { ...ball.velocity },
          angularVelocity: { ...ball.angularVelocity },
        },
      },
    );
    this.frames.delete(tick - MAX_LEAD - 8);
  }

  // The other player's whole body follows a clock that never advances
  // past received input. Absorb packet bunching without speeding up a
  // swing every time two acknowledgements arrive in the same frame.
  private advancePeer(view: Duel, lead: number): void {
    if (this.feed !== view.feed || view.tick - this.latest > 1) {
      this.feed = view.feed;
      const previous = this.frames.get(view.tick - 1);
      this.cursor = this.opponent = previous?.feed === view.feed ? view.tick - 1 : view.tick;
      this.remoteAge = view.age;
    }
    this.latest = view.tick;
    this.buffer += Math.min(0.13, (lead + 2 - this.buffer) * 0.045);
    const lag = view.tick - this.opponent - 1;
    const rate = Math.max(0.76, Math.min(1.48, 1 + (lag - this.buffer) * 0.14));
    this.opponent = Math.max(this.opponent, Math.min(view.tick - lead, this.opponent + rate));
  }

  private advance(view: Duel, lead: number): number {
    this.advancePeer(view, lead);
    const prev = this.frames.get(Math.floor(this.cursor));
    const sign = this.side === "home" ? 1 : -1;
    const z = prev ? prev.ball.position.z * sign : view.ball.position.z;
    const incoming = (prev?.ball.velocity.z ?? 0) * sign > 0;
    const away = Math.min(1, Math.max(0, (0.82 - z) / 1.65));
    const distance = view.tick - this.cursor;
    const delay = view.outcome ? 0 : away * (view.tick - this.opponent);
    const speed = incoming
      ? this.catchUp(distance, z, Math.abs(prev?.ball.velocity.z ?? 0))
      : Math.min(1.45, Math.max(0.42, distance - delay));
    // During a stall, stop at the last known far-side sample instead of
    // showing a speculative miss followed by a second, corrected hit.
    if (!incoming && !view.outcome && away === 1 && this.cursor + speed >= this.opponent)
      return Math.max(this.cursor, this.opponent);
    return Math.min(view.tick, this.cursor + speed);
  }

  // Once the return is known, a later stall should not slow that same
  // flight again. Spend the remaining delay before the near contact zone.
  private catchUp(distance: number, z: number, speed: number): number {
    const ticks = Math.max(0, 0.74 - z) * SIMULATION_HZ * 1.24 / Math.max(1, speed);
    const lag = Math.max(0, distance - 1);
    const rate = 1 + lag / Math.max(1, ticks - lag);
    // Bound the apparent speed of a hard drive as well as the playback
    // multiplier. Always make progress towards live time.
    const limit = Math.max(1.15, 18.5 / Math.max(1, speed));
    return Math.min(3.35, limit, Math.max(1.15, rate));
  }

  private impacts(next: number): CourtContact[] {
    const hits: CourtContact[] = [];
    for (let i = Math.floor(this.cursor) + 1; i <= Math.ceil(next); i++) {
      for (const hit of this.frames.get(i)?.hits ?? []) {
        const at = i - 1 + hit.time * SIMULATION_HZ;
        if (at > this.cursor && at <= next) {
          const time = (at - this.cursor) / (next - this.cursor) / SIMULATION_HZ;
          hits.push({ ...hit, time });
        }
      }
    }
    return this.side === "home" ? hits : hits.map(turnContact);
  }

  private pose(view: Duel): void {
    const b = this.frames.get(Math.ceil(this.opponent));
    if (!b || b.feed !== view.feed)
      return;
    const last = this.frames.get(Math.floor(this.opponent));
    const a = last?.feed === b.feed ? last : b;
    const t = this.opponent - Math.floor(this.opponent);
    const { remote: start } = a;
    const { remote: end } = b;
    const blade = {
      position: position(start.position, end.position, t),
      pitch: between(start.pitch, end.pitch, t),
      roll: between(start.roll, end.roll, t),
      yaw: between(start.yaw, end.yaw, t),
    };
    // Never mutate objects shared with prediction or the confirmed state.
    const player = { ...view.away.player, position: position(a.feet, b.feet, t) };
    view.away = { ...view.away, player, hand: { ...view.away.hand, blade } };
    this.remoteAge = between(a.age, b.age, t);
    if (view.service.seat === "away:1")
      view.service = { ...view.service, phase: b.phase, at: b.at };
  }

  present(view: Duel, lead: number): CourtContact[] {
    if (view.tick === this.latest)
      return [];
    const next = this.advance(view, lead);
    this.pose(view);
    const hits = this.impacts(next);
    this.cursor = next;
    const b = this.frames.get(Math.ceil(next));
    if (!b || b.feed !== view.feed)
      return hits;
    const last = this.frames.get(Math.floor(next));
    const a = last?.feed === b.feed ? last : b;
    const t = next - Math.floor(next);
    const p = position(a.ball.position, b.ball.position, t);
    view.ball = { ...b.ball, position: p };
    if (this.side === "away")
      view.ball = turnBall(view.ball);
    return hits;
  }
}
