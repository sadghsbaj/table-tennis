import { createBallMachine, stepBallMachine, type BallMachine } from "./machine";
import { createRallyHand, stepRallyHand } from "./rally";
import { createGameState } from "./state";
import { createTeammate, teammateInput, type Seat, type Teammate } from "./teammate";
import type { CourtContact, TeamReceive } from "./bounce";
import type { TickInput } from "./input";
import type { PaddleSweep, SeatId, SeatSweep } from "./paddle-contact";

type FeedLane = "Left" | "Middle" | "Right";
export type FeedPattern = FeedLane | "Mix";

export interface HomePair {
  local: Seat;
  mate: Seat;
  bot: Teammate;
}

export interface DoublesDrill extends BallMachine, HomePair {
  pattern: FeedPattern;
  tick: number;
  phase: TeamReceive["phase"];
  lastHit: { tick: number; time: number; seat: SeatId; feed: number } | undefined;
}

export function createHomePair(): HomePair {
  const [left, right] = createGameState("doubles").home;
  if (!left || !right)
    throw new Error("Missing doubles players");
  // Stagger the blades so a missed centre ball can reach the covering player.
  right.position.z += 0.17;
  return {
    local: { id: "home:1", player: left, hand: createRallyHand(left) },
    bot: createTeammate(1),
    mate: { id: "home:2", player: right, hand: createRallyHand(right) },
  };
}

export function createDoublesDrill(pattern: FeedPattern = "Mix"): DoublesDrill {
  return {
    ...createBallMachine(),
    ...createHomePair(),
    pattern,
    tick: 0,
    phase: "waiting",
    lastHit: undefined,
  };
}

export function feedLane(pattern: FeedPattern, feed: number): FeedLane {
  if (pattern !== "Mix")
    return pattern;
  return feed % 3 === 1 ? "Left" : feed % 3 === 2 ? "Middle" : "Right";
}

export function stepDoublesDrill(
  drill: DoublesDrill,
  local: PaddleSweep,
  mateInput?: TickInput,
): CourtContact[] {
  const lane = feedLane(drill.pattern, drill.feed);
  const { player, hand, id } = drill.mate;
  const from = hand.blade;
  const ball = drill.age >= 0 && !drill.struck ? drill.ball : undefined;
  const input = mateInput ??
    teammateInput(drill.bot, drill.mate, drill.local, ball, drill.phase === "open");
  const playing = mateInput || drill.bot.role === "cover" || drill.bot.role === "take";
  const to = stepRallyHand(hand, player, { block: true }, input, playing ? ball : undefined);
  const paddles: SeatSweep[] = [{ ...local, seat: drill.local.id }, { from, to, seat: id }];
  const receive: TeamReceive = { team: "home", phase: drill.phase, paddles };
  const feed = drill.feed;
  const speed = lane === "Left" ? -0.67 : lane === "Right" ? 0.67 : 0;
  const hits = stepBallMachine(drill, receive, false, speed);
  drill.tick++;
  drill.phase = feed === drill.feed ? receive.phase : "waiting";
  for (const hit of hits)
    if (hit.kind === "paddle" && hit.seat)
      drill.lastHit = { tick: drill.tick, time: hit.time, seat: hit.seat, feed };
  return hits;
}
