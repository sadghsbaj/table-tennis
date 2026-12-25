import { missedTable, type CourtContact, type TeamReceive } from "./bounce";
import { awardPoint, opposite, type Match, type Side } from "./match";
import { judgeServe, type Service } from "./service";
import { obstructed } from "./training";
import { BALL, SIMULATION_HZ as HZ } from "./world";
import type { BallMachine } from "./machine";
import type { SeatId } from "./paddle-contact";

export interface SeatService extends Service {
  seat: SeatId;
}

// Shared point rules. "struck" means the last stroke came from home.
// Seat controllers own movement and choose when to prepare the next shot.
export interface Point extends BallMachine {
  match?: Match;
  service: SeatService | undefined;
  decision?: { at: number; winner?: Side };
  phase: TeamReceive["phase"];
  recovery: { at: number; right: number; forward: number } | undefined;
  lastHit?: SeatId;
  returns: number;
  best: number;
  outcome?: string;
  restartAt: number;
}

function pointWinner(state: Point, outcome: string): Side | undefined {
  if (outcome === "Let")
    return;
  const striker = state.struck ? "player" : "bot";
  return state.phase === "open" || outcome === "Obstruction" ? striker : opposite(striker);
}

function finish(state: Point, outcome: string): void {
  state.outcome = outcome;
  state.restartAt = state.age + Math.round((state.match ? 1.15 : 1) * HZ);
  if (state.match) {
    const winner = pointWinner(state, outcome);
    state.decision = { at: state.age, winner };
    if (winner)
      state.match = awardPoint(state.match, winner);
  }
  state.recovery = { at: state.age + 10, right: 0, forward: 0 };
}

export function observe(state: Point, hit: CourtContact): void {
  if (hit.kind === "paddle") {
    state.lastHit = hit.seat;
    state.struck = !state.struck;
    state.phase = "waiting";
    if (hit.seat === "home:1")
      state.recovery = { at: state.age + 21, right: 0, forward: 0 };
    return;
  }
  if (hit.kind === "body")
    return finish(state, state.phase === "waiting" && obstructed(hit) ? "Obstruction" : "Body");
  if (hit.kind === "side")
    return finish(state, "Side");
  if (hit.kind !== "table" && hit.kind !== "edge")
    return;
  if (state.phase === "open")
    return finish(state, "Double bounce");
  if (state.struck !== hit.point.z < 0)
    return finish(state, "Too short");
  state.phase = "open";
  if (state.lastHit) {
    state.returns++;
    state.best = Math.max(state.best, state.returns);
  }
}

export function observeServe(state: Point, service: SeatService, hit: CourtContact): void {
  if (hit.kind === "body" && service.phase === "second" && obstructed(hit))
    return finish(state, service.net ? "Let" : "Obstruction");
  const result = judgeServe(service, hit, state.struck);
  if (result)
    return finish(state, result);
  if (hit.kind === "paddle") {
    hit.seat = service.seat;
    if (service.seat === "home:1")
      state.recovery = { at: state.age + 8, right: 0, forward: 0 };
  }
  if (service.phase === "live")
    state.phase = "open";
}

function checkServe(state: Point, service: SeatService): void {
  if (service.phase === "ready")
    return;
  if (service.phase === "toss" && state.age > service.at)
    finish(state, "Missed serve");
  else if (missedTable(state.ball.position) || state.age > service.at + 2 * HZ)
    finish(state, service.net ? "Serve into net" : "Serve out");
}

export function checkEnd(state: Point): void {
  const { service, ball } = state;
  if (service && service.phase !== "live")
    return checkServe(state, service);
  const p = ball.position;
  if (Math.abs(p.z) > 2.48 || p.y <= BALL.radius || missedTable(p))
    finish(state, state.phase === "open" ? "Miss" : "Out");
}
