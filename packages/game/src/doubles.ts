import { createBallMachine, stepBallMachine, type BallMachine } from "./machine";
import { createRallyHand, stepRallyHand, type RallyHand } from "./rally";
import { createGameState, type PlayerState } from "./state";
import type { CourtContact, TeamReceive } from "./bounce";
import type { TickInput } from "./input";
import type { PaddleSweep, SeatId, SeatSweep } from "./paddle-contact";

type FeedLane = "Left" | "Middle" | "Right";
export type FeedPattern = FeedLane | "Mix";

interface Seat {
  readonly id: SeatId;
  player: PlayerState;
  hand: RallyHand;
}

export interface DoublesDrill extends BallMachine {
  local: Seat;
  mate: Seat;
  pattern: FeedPattern;
  tick: number;
  phase: TeamReceive["phase"];
  lastHit: { tick: number; time: number; seat: SeatId; feed: number } | undefined;
}

export function createDoublesDrill(pattern: FeedPattern = "Mix"): DoublesDrill {
  const [left, right] = createGameState("doubles").home;
  if (!left || !right)
    throw new Error("Missing doubles players");
  // Stagger the blades so a missed centre ball can reach the covering player.
  right.position.z += 0.17;
  return {
    ...createBallMachine(),
    local: { id: "home:1", player: left, hand: createRallyHand(left) },
    mate: { id: "home:2", player: right, hand: createRallyHand(right) },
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

function cover(drill: DoublesDrill, lane: FeedLane): TickInput {
  const target = lane === "Middle" ? 0 : 0.38;
  const delta = target - drill.mate.player.position.x;
  return {
    movement: { right: Math.max(-1, Math.min(1, delta * 6)), forward: 0 },
    paddle: { right: 0, forward: 0 },
    primary: { held: false, pressed: false, released: false },
  };
}

export function stepDoublesDrill(
  drill: DoublesDrill,
  local: PaddleSweep,
  mateInput?: TickInput,
): CourtContact[] {
  const lane = feedLane(drill.pattern, drill.feed);
  const { player, hand, id } = drill.mate;
  const from = hand.blade;
  const to = stepRallyHand(
    hand,
    player,
    { block: true },
    mateInput ?? cover(drill, lane),
    drill.age >= 0 && !drill.struck ? drill.ball : undefined,
  );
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
