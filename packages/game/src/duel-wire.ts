import { opposite } from "./match";
import { halfTurn, turnBall } from "./team-body";
import type { CourtContact } from "./bounce";
import type { Duel, SeatInput } from "./duel";
import type { Team } from "./paddle-contact";

export const MAX_LEAD = 48;
export type Sample = [number, number, number, number, number];
export type Command = { type: "ready"; active: boolean }
  | { type: "reset" | "sync"; epoch: number }
  | { type: "input"; epoch: number; tick: number; samples: Sample[] }
  | { type: "ping"; time: number; rtt: number };
export type Update = { type: "pong"; time: number; peer: number }
  | { type: "state"; epoch: number; game: Duel; connected: boolean; playing: boolean }
  | {
    type: "frame";
    skew?: number;
    epoch: number;
    tick: number;
    pairs: [Sample, Sample][];
    check: number;
  };

export function packInput(input: SeatInput): Sample {
  const { movement: m, paddle: p, primary: b } = input;
  const flags = Number(input.block) +
    2 * Number(input.manual) +
    4 * Number(!!p.flip) +
    8 * Number(b.pressed) +
    16 * Number(b.held) +
    32 * Number(b.released);
  return [m.right, m.forward, p.right, p.forward, flags];
}

export function validSample(value: unknown): value is Sample {
  return (
    Array.isArray(value) &&
    value.length === 5 &&
    value.every(Number.isFinite) &&
    Math.abs(value[0]) <= 1 &&
    Math.abs(value[1]) <= 1 &&
    Math.abs(value[2]) <= 65536 &&
    Math.abs(value[3]) <= 65536 &&
    Number.isInteger(value[4]) &&
    value[4] >= 0 &&
    value[4] < 64
  );
}

export function unpackInput([right, forward, x, y, flags]: Sample): SeatInput {
  return {
    movement: { right, forward },
    paddle: { right: x, forward: y, flip: !!(flags & 4) },
    primary: { pressed: !!(flags & 8), held: !!(flags & 16), released: !!(flags & 32) },
    block: !!(flags & 1),
    manual: !!(flags & 2),
  };
}

// A small drift detector for agreed ticks. Ignore sub-micrometre noise.
export function duelCheck(game: Duel): number {
  const { ball, home, away, service, match } = game;
  let sum = 17;
  function mix(value: number): void {
    sum = Math.imul(sum, 31) + Math.round(value * 1e6) | 0;
  }
  for (const v of [
    ball.position,
    ball.velocity,
    ball.angularVelocity,
    home.hand.blade.position,
    away.hand.blade.position,
  ]) {
    mix(v.x);
    mix(v.y);
    mix(v.z);
  }
  for (const seat of [home, away]) {
    mix(seat.player.position.x);
    mix(seat.player.position.z);
    mix(seat.hand.blade.yaw);
    mix(seat.hand.blade.pitch);
  }
  for (const v of [
    game.feed,
    game.age,
    match.player,
    match.bot,
    Number(game.struck),
    Number(match.server === "player"),
    Number(game.phase === "open"),
    game.returns,
  ])
    mix(v);
  for (const c of service.phase + service.seat + game.outcome)
    sum = Math.imul(sum, 31) + c.charCodeAt(0) | 0;
  return sum;
}

// Keep both simulations in server coordinates, including spin and scoring.
// Only the view uses the far player's frame. Hands are already seat-local.
export function duelView(game: Duel, side: Team): Duel {
  if (side === "home")
    return game;
  const { match, service, decision } = game;
  return {
    ...game,
    home: { ...game.away, id: "home:1" },
    away: { ...game.home, id: "away:1" },
    ball: turnBall(game.ball),
    struck: !game.struck,
    recovery: game.awayRecovery,
    awayRecovery: game.recovery,
    service: { ...service, seat: service.seat === "home:1" ? "away:1" : "home:1" },
    lastHit: game.lastHit && (game.lastHit === "home:1" ? "away:1" : "home:1"),
    decision: decision && { ...decision, winner: decision.winner && opposite(decision.winner) },
    match: {
      ...match,
      player: match.bot,
      bot: match.player,
      server: opposite(match.server),
      first: opposite(match.first),
      winner: match.winner && opposite(match.winner),
      point: match.point && opposite(match.point),
      botServes: match.player + match.bot - match.botServes,
    },
  };
}

export function turnContact(hit: CourtContact): CourtContact {
  const view = {
    ...hit,
    point: halfTurn(hit.point),
    normal: halfTurn(hit.normal),
    incoming: turnBall(hit.incoming),
    outgoing: turnBall(hit.outgoing),
  };
  if ("surfaceVelocity" in view)
    view.surfaceVelocity = halfTurn(view.surfaceVelocity);
  if (view.kind === "paddle") {
    view.seat = view.seat === "home:1" ? "away:1" : "home:1";
    if (view.rubberAxis)
      view.rubberAxis = halfTurn(view.rubberAxis);
  }
  return view;
}
