import { servingSeat, type Match } from "./match";
import { createService, presentBall, release, TOSS_TICKS, type Service } from "./service";
import type { PaddleSweep, SeatId } from "./paddle-contact";
import type { TeamActor, TeamRally } from "./team-rally";

export interface TeamService extends Service {
  seat: SeatId;
}

// A bot always performs the authored serve facing +Z. The teammate's
// toss, grip and angular velocity rotate together with the whole actor.
export function setupServe(state: TeamRally, match: Match): TeamService {
  const seat = servingSeat(match);
  const turn = match.player + match.bot;
  const ball = state.ball;
  if (seat === "home:1") {
    const service = createService("player", turn, ball);
    presentBall(ball, state.pair.local.player);
    return { ...service, seat };
  }
  const actor = seat === "home:2" ? state.mate : seat === "away:1" ? state.left : state.right;
  const origin = actor.home ? -actor.origin : actor.origin;
  // Vary placement between a diagonal serve and one down the line.
  const target = (turn % 2 ? 0.68 : -0.75) * origin;
  const service = createService("bot", turn, ball, target - origin);
  ball.position.x = actor.origin;
  if (actor.home)
    ball.position.z *= -1;
  return { ...service, seat };
}

export function serving(state: TeamRally, actor: TeamActor): boolean {
  const service = state.service;
  return !!service && service.seat === actor.id && state.age < service.at + 56;
}

export function releaseBot(state: TeamRally): void {
  const service = state.service;
  if (
    service?.server === "bot" && service.phase === "ready" && state.age === service.at - TOSS_TICKS
  )
    release(service, state.ball, state.age);
}

export function serverSweep(state: TeamRally, service: TeamService, local: PaddleSweep): PaddleSweep
  | undefined {
  if (service.phase !== "toss" || !service.stroke || state.age <= service.at - 5)
    return;
  if (service.seat === "home:1")
    return local;
  const actor = service.seat === "home:2"
    ? state.mate
    : service.seat === "away:1" ? state.left : state.right;
  return { from: actor.lastPose.blade, to: actor.pose.blade };
}
