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
  private feed = -1;
  private side: Team;
  private latest = 0;

  constructor(side: Team) {
    this.side = side;
  }

  clear(): void {
    this.frames.clear();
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
        ball: {
          position: { ...ball.position },
          velocity: { ...ball.velocity },
          angularVelocity: { ...ball.angularVelocity },
        },
      },
    );
    this.frames.delete(tick - MAX_LEAD - 8);
  }

  private advance(view: Duel, lead: number): number {
    if (this.feed !== view.feed || view.tick - this.latest > 1) {
      this.feed = view.feed;
      this.cursor = view.tick - 1;
    }
    this.latest = view.tick;
    this.buffer = Math.max(lead + 1, this.buffer - 0.045);
    const prev = this.frames.get(Math.floor(this.cursor));
    const z = (prev?.ball.position.z ?? 0) * (this.side === "home" ? 1 : -1);
    const incoming = (prev?.ball.velocity.z ?? 0) * (this.side === "home" ? 1 : -1) > 0;
    const away = Math.min(1, Math.max(0, (0.82 - z) / (incoming ? 2.12 : 1.65)));
    const delay = view.outcome ? 0 : away * Math.min(this.buffer, 28);
    const distance = view.tick - this.cursor;
    const speed = Math.min(2.22, Math.max(0.52, distance - delay));
    // Catch up in time even for a fast counter coming out of a long stall.
    return Math.min(view.tick, this.cursor + (z > 0.85 ? distance : speed));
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

  present(view: Duel, lead: number): CourtContact[] {
    if (view.tick === this.latest)
      return [];
    const next = this.advance(view, lead);
    const hits = this.impacts(next);
    this.cursor = next;
    const b = this.frames.get(Math.ceil(next));
    if (!b || b.feed !== view.feed)
      return hits;
    const last = this.frames.get(Math.floor(next));
    const a = last?.feed === b.feed ? last : b;
    const t = next - Math.floor(next);
    const p = position(a.ball.position, b.ball.position, t);
    const { remote: start } = a;
    const { remote: end } = b;
    const blade = {
      position: position(start.position, end.position, t),
      pitch: between(start.pitch, end.pitch, t),
      roll: between(start.roll, end.roll, t),
      yaw: between(start.yaw, end.yaw, t),
    };
    // Never mutate objects shared with prediction or the confirmed state.
    view.away = { ...view.away, hand: { ...view.away.hand, blade } };
    view.ball = { ...b.ball, position: p };
    if (this.side === "away")
      view.ball = turnBall(view.ball);
    return hits;
  }
}
