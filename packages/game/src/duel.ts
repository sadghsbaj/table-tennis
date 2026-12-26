import { stepCourtFlight, type CourtContact } from "./bounce";
import { createBallMachine } from "./machine";
import { startMatch, type Match } from "./match";
import { checkEnd, observe, observeServe, type Point, type SeatService } from "./point";
import { createRallyHand } from "./rally";
import { createService, presentBall, servingHand } from "./service";
import { createGameState } from "./state";
import { teamBody, turnBall, worldBlade, type TeamPose } from "./team-body";
import { stepTrainingHand } from "./training";
import { BALL } from "./world";
import type { TickInput } from "./input";
import type { SeatSweep, Team } from "./paddle-contact";
import type { Seat } from "./teammate";

export interface SeatInput extends TickInput {
  block: boolean;
  manual: boolean;
}

export type DuelInputs = Record<Team, SeatInput>;

// Both hands use the same local coordinates. Only the ball and collision
// poses cross the boundary into the shared court frame.
export interface Duel extends Point {
  tick: number;
  home: Seat;
  away: Seat;
  awayRecovery: Point["recovery"];
  match: Match;
  service: SeatService;
}

function seat(side: Team): Seat {
  const [player] = createGameState("singles").home;
  if (!player)
    throw new Error("Missing singles seat");
  return { id: `${side}:1`, player, hand: createRallyHand(player) };
}

function begin(match: Match, home: Seat, away: Seat, feed: number): Point
& { service: SeatService } {
  const { ball } = createBallMachine();
  const local = match.server === "player";
  const server = local ? home : away;
  // Both seats use the mouse-driven serve in their own frame. The seat
  // ID determines who serves and which half must be hit first.
  const service = createService("player", feed - 1, ball);
  if (feed === 1)
    server.hand.blade = servingHand(service, ball, 0, server.player, server.hand.blade);
  else
    presentBall(ball, server.player);
  return {
    feed,
    age: 0,
    ball: local ? ball : turnBall(ball),
    struck: local,
    service: { ...service, seat: server.id },
    decision: undefined,
    recovery: undefined,
    phase: "waiting",
    lastHit: undefined,
    returns: 0,
    best: 0,
    outcome: undefined,
    restartAt: 0,
  };
}

export function createDuel(first: Team = "away"): Duel {
  const match = startMatch({ first: first === "home" ? "player" : "bot", difficulty: "Easy" });
  const home = seat("home");
  const away = seat("away");
  return { ...begin(match, home, away, 1), match, home, away, tick: 0, awayRecovery: undefined };
}

export function duelPose(seat: Seat): TeamPose {
  const { x, z } = seat.player.position;
  const blade = seat.hand.blade;
  return (
    seat.id === "home:1" ? { x, z, blade } : { x: -x, z: -z, blade: worldBlade(blade, 0, true) }
  );
}

function move(state: Duel, side: Team, input: SeatInput): TeamPose {
  const self = state[side];
  const home = side === "home";
  const { service, age, feed, outcome } = state;
  const server = service.seat === self.id;
  const view = {
    age,
    feed,
    outcome,
    service: server ? service : undefined,
    ball: home ? state.ball : turnBall(state.ball),
    struck: service.phase !== "live" || state.struck === home,
    recovery: home ? state.recovery : state.awayRecovery,
  };
  // Read the height of a deep serve after it clears the net. The normal
  // receiving stroke and legal contact still wait for our table bounce.
  const prepare = !server &&
    !outcome &&
    service.phase === "second" &&
    !service.net &&
    view.ball.position.z > 0;
  const controls = {
    block: input.block,
    duel: true,
    incomingServe: prepare ? view.ball : undefined,
  };
  self.hand.paddle.manual = input.manual;
  stepTrainingHand(view, self.hand, self.player, controls, input);
  if (home)
    state.recovery = view.recovery;
  else {
    state.awayRecovery = view.recovery;
    if (server && service.phase !== "live")
      state.ball = turnBall(view.ball);
  }
  return duelPose(self);
}

function flight(
  state: Duel,
  server: SeatSweep,
  receiver: SeatSweep,
  previous: TeamPose,
  next: TeamPose,
): CourtContact[] {
  const { service, ball, age } = state;
  const receive = service.phase === "live" || service.phase === "second";
  const body = receive && Math.abs(ball.position.z) > 1.03 ? teamBody(previous, next) : undefined;
  if (!receive || service.phase === "second" && service.net) {
    const swing = service.phase === "toss" && service.stroke && age > service.at - 5;
    return stepCourtFlight(ball, "air", swing ? server : undefined, body);
  }
  return stepCourtFlight(
    ball,
    "air",
    {
      team: state.struck ? "away" : "home",
      phase: state.phase,
      paddles: [receiver],
    },
    body,
  );
}

function resolve(state: Duel, hits: CourtContact[]): void {
  for (const hit of hits) {
    const serving = state.service.phase !== "live";
    if (serving)
      observeServe(state, state.service, hit);
    else
      observe(state, hit);
    if (hit.kind === "paddle" && hit.seat === "away:1")
      state.awayRecovery = { at: state.age + (serving ? 8 : 21), right: 0, forward: 0 };
    if (state.outcome)
      break;
  }
  if (!state.outcome)
    checkEnd(state);
  if (state.outcome)
    state.awayRecovery = { at: state.age + 10, right: 0, forward: 0 };
}

// A single authority consumes one input from each seat per simulation tick.
// The tick is monotonic across points, including lets and serve rotation.
export function stepDuel(state: Duel, inputs: DuelInputs): CourtContact[] {
  if (state.match.winner)
    return [];
  state.tick++;
  if (state.outcome && state.age >= state.restartAt) {
    Object.assign(
      state,
      begin(state.match, state.home, state.away, state.feed + 1),
      {
        best: state.best,
        awayRecovery: undefined,
      },
    );
  }
  const home = duelPose(state.home);
  const away = duelPose(state.away);
  const a = move(state, "home", inputs.home);
  const b = move(state, "away", inputs.away);
  state.age++;
  if (state.service.phase === "ready")
    return [];
  if (state.outcome)
    return state.ball.position.y > BALL.radius ? stepCourtFlight(state.ball) : [];
  const near = {
    seat: state.home.id,
    brush: inputs.home.block && state.service.phase === "live"
      ? Math.abs(state.home.hand.touch)
      : undefined,
    from: home.blade,
    to: a.blade,
  };
  const far = {
    seat: state.away.id,
    brush: inputs.away.block && state.service.phase === "live"
      ? Math.abs(state.away.hand.touch)
      : undefined,
    from: away.blade,
    to: b.blade,
  };
  const hits = state.struck ? flight(state, near, far, away, b) : flight(state, far, near, home, a);
  resolve(state, hits);
  return hits;
}
