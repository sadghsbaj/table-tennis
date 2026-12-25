import { createBot, type Bot } from "./bot";
import { missedTable, stepCourtFlight, type CourtContact } from "./bounce";
import { createBallMachine, stepBallMachine, type BallMachine } from "./machine";
import { awardPoint, opposite, type Match, type Side } from "./match";
import { recoverPaddle, type PaddlePose } from "./paddle";
import { blend, partnerPose, planCounter, READY, tossBall, type Counter } from "./partner";
import { stepRallyHand, type RallyControls, type RallyHand } from "./rally";
import {
  createService,
  judgeServe,
  release,
  servingHand,
  TOSS_TICKS,
  type ServeMode,
  type ServeResult,
  type Service,
} from "./service";
import { BALL, SIMULATION_HZ, TABLE } from "./world";
import type { BodySweep } from "./body-contact";
import type { TickInput } from "./input";
import type { PaddleSweep } from "./paddle-contact";
import type { PlayerState } from "./state";

type Outcome = ServeResult
  | "Miss"
  | "Too short"
  | "Net"
  | "Long"
  | "Wide"
  | "Winner"
  | "Obstruction"
  | "Double bounce";

export type PartnerBody = (state: Training, previous: PaddlePose) => readonly BodySweep[];

export interface Training extends BallMachine {
  match: Match | undefined;
  bot: Bot | undefined;
  net: boolean;
  service: Service | undefined;
  partner: PaddlePose;
  counter: Counter | undefined;
  bounced: boolean;
  returns: number;
  best: number;
  outcome: Outcome | undefined;
  decision: { at: number; winner: Side | undefined } | undefined;
  restartAt: number;
  recovery: { at: number; right: number; forward: number } | undefined;
}

export function createTraining(mode?: ServeMode, turn = 0, match?: Match): Training {
  const feed = createBallMachine();
  const service = match
    ? createService(match.server, match.botServes, feed.ball)
    : mode && createService(mode, turn, feed.ball);
  return {
    ...feed,
    match,
    bot: createBot(match?.difficulty),
    net: false,
    age: service ? 0 : feed.age,
    service,
    partner: service ? READY : partnerPose(undefined, feed.age),
    counter: undefined,
    bounced: false,
    returns: 0,
    best: 0,
    outcome: undefined,
    decision: undefined,
    restartAt: 0,
    recovery: undefined,
  };
}

function pointWinner(state: Training, outcome: Outcome): Side {
  if (outcome === "Obstruction")
    return "player";
  const { service } = state;
  if (service && service.phase !== "live")
    return opposite(service.server);
  return outcome === "Winner" ? "player" : "bot";
}

function finish(state: Training, outcome: Outcome): void {
  state.outcome = outcome;
  const winner = outcome === "Let" ? undefined : pointWinner(state, outcome);
  state.decision = { at: state.age, winner };
  if (state.match && winner)
    state.match = awardPoint(state.match, winner);
  state.recovery = { at: state.age + 12, right: 0, forward: 0 };
  state.restartAt = state.age + Math.round((state.match ? 1.15 : 0.65) * SIMULATION_HZ);
}

type HandState = Pick<Training, "recovery" | "age" | "service" | "feed" | "ball" | "struck">
& {
  outcome?: string;
};

// Allow the follow-through, then bring an idle hand back to centre. A new
// gesture takes priority on its own axis, even after the mouse stops.
export function stepTrainingHand(
  state: HandState,
  hand: RallyHand,
  player: PlayerState,
  controls: RallyControls,
  input?: TickInput,
): PaddlePose {
  recoverHand(state, hand, input);
  const { service, age } = state;
  const serving = service && service.phase !== "live" && !state.outcome;
  const live = !serving && age >= 0 && !state.struck && !state.outcome;
  const previous = hand.blade;
  const blade = stepRallyHand(hand, player, controls, input, live ? state.ball : undefined);
  if (service?.server !== "player")
    return blade;
  if (serving || service.stroke && age < service.at + 56) {
    const pose = servingHand(service, state.ball, age, player, blade, input);
    hand.blade = state.feed > 1 && age < 20 ? blend(previous, pose, 0.3) : pose;
  } else if (state.outcome === "Missed serve" && age < service.at + 20)
    hand.blade = blend(previous, blade, 0.3);
  return hand.blade;
}

function recoverHand(state: HandState, hand: RallyHand, input?: TickInput): void {
  const { recovery } = state;
  if (recovery && input && state.age >= recovery.at) {
    if (state.age - recovery.at > SIMULATION_HZ / 2)
      state.recovery = undefined;
    else
      recoverPaddle(hand.paddle, recovery, input.paddle, state.age - recovery.at);
  }
}

function land(state: Training, z: number): void {
  if (state.bounced)
    return finish(state, state.struck ? "Winner" : "Double bounce");
  const away = z < 0;
  if (away !== state.struck)
    return finish(state, state.struck ? state.net ? "Net" : "Too short" : "Winner");
  state.bounced = true;
  if (state.struck) {
    state.returns++;
    state.best = Math.max(state.best, state.returns);
  }
}

function strike(state: Training, remote: boolean): void {
  state.net = false;
  state.struck = !state.struck;
  state.bounced = false;
  if (state.struck) {
    state.recovery = { at: state.age + 21, right: 0, forward: 0 };
    if (remote) {
      state.counter = undefined;
      return;
    }
    state.counter = planCounter(
      state.ball,
      state.partner,
      state.age,
      state.returns,
      state.feed,
      state.bot,
    );
  }
}

// Before the first bounce on the receiving side, a
// ball over the deck (or still travelling in) cannot be caught for an out.
export function obstructed(hit: CourtContact): boolean {
  const { position, velocity } = hit.incoming;
  const withinWidth = Math.abs(position.x) <= TABLE.width / 2 || position.x * velocity.x < 0;
  const withinLength = Math.abs(position.z) <= TABLE.length / 2 || position.z * velocity.z < 0;
  return position.y >= TABLE.height && withinWidth && withinLength;
}

function observe(state: Training, hit: CourtContact, remote: boolean): void {
  if (hit.kind === "paddle")
    return strike(state, remote);
  if (hit.kind === "body")
    return finish(state, state.bounced ? "Winner" : obstructed(hit) ? "Obstruction" : "Long");
  if (hit.kind === "table" || hit.kind === "edge")
    return land(state, hit.point.z);
  if (hit.kind === "side")
    return finish(state, state.struck ? "Wide" : "Winner");
  // A slow cord can still drop in. Let the next landing decide.
  state.net = true;
}

function checkMiss(state: Training): void {
  const ball = state.ball.position;
  const miss = !state.bounced && missedTable(ball);
  const pastPlayer = ball.y <= BALL.radius || ball.z > 2.45 || ball.z < -2.05;
  if (!miss && !pastPlayer)
    return;
  if (!state.struck)
    return finish(state, state.bounced ? "Miss" : "Winner");
  if (state.bounced)
    return finish(state, "Winner");
  if (miss === "wide")
    return finish(state, "Wide");
  // A drive can pass the partner while still high. A ball deflected
  // back past the player never made it to the far end.
  finish(state, ball.z > 0 ? "Too short" : "Long");
}

function observeService(state: Training, service: Service, hit: CourtContact): void {
  if (hit.kind === "body" && service.phase === "second" && obstructed(hit))
    return finish(state, service.net ? "Let" : "Obstruction");
  const result = judgeServe(service, hit);
  if (result)
    return finish(state, result);
  if (service.phase === "live") {
    state.bounced = true;
    return;
  }
  if (service.server !== "player")
    return;
  if (hit.kind === "paddle") {
    state.struck = true;
    state.recovery = { at: state.age + 8, right: 0, forward: 0 };
  }
  // The return planner expects only the receiving bounce ahead of it.
  if (service.phase === "second" && !service.net)
    state.counter = planCounter(state.ball, state.partner, state.age, 0, state.feed, state.bot);
}

function serviceSweep(
  state: Training,
  service: Service,
  from: PaddlePose,
  player?: PaddleSweep,
): PaddleSweep | undefined {
  if (service.phase !== "toss" || !service.stroke || state.age <= service.at - 5)
    return;
  return service.server === "player" ? player : { from, to: state.partner };
}

function stepService(
  state: Training,
  service: Service,
  player?: PaddleSweep,
  body?: PartnerBody,
): CourtContact[] {
  const home = service.server === "player";
  const from = state.partner;
  if (!home && service.phase === "ready" && state.age === service.at - TOSS_TICKS)
    release(service, state.ball, state.age);
  state.age++;
  state.partner = trainingPose(state);
  if (service.phase === "ready")
    return [];

  const paddle = serviceSweep(state, service, from, player);
  const parts = partnerParts(state, from, body);
  const hits = stepCourtFlight(state.ball, "air", paddle, parts);
  for (const hit of hits) {
    observeService(state, service, hit);
    if (state.outcome || service.phase === "live")
      return hits;
  }
  if (service.phase === "toss" && state.age > service.at)
    finish(state, "Missed serve");
  else if (missedTable(state.ball.position) || state.age > service.at + 2 * SIMULATION_HZ)
    finish(state, service.net ? "Serve into net" : "Serve out");
  return hits;
}

/** Play one ball until the rally actually ends. Only the receiver can hit,
 * and only after the first bounce on the receiving half. */
export function stepTraining(
  state: Training,
  player?: PaddleSweep,
  body?: PartnerBody,
  remote = false,
): CourtContact[] {
  if (state.match?.winner)
    return [];
  if (state.age < 0) {
    state.partner = partnerPose(undefined, state.age + 1);
    tossBall(state.ball, state.age + 1);
    return stepBallMachine(state);
  }
  const { service } = state;
  if (state.outcome && state.age >= state.restartAt) {
    const turn = service && service.turn + Number(state.outcome !== "Let");
    Object.assign(
      state,
      createTraining(service?.mode, turn, state.match),
      { feed: state.feed + 1, best: state.best },
    );
    return [];
  }
  if (service && !state.outcome && service.phase !== "live")
    return stepService(state, service, player, body);
  return playBall(state, remote, player, body);
}

function trainingPose({ service, counter, age }: Training): PaddlePose {
  if (!counter && service?.server === "player")
    return READY;
  return partnerPose(counter ?? service?.stroke, age);
}

function partnerParts(state: Training, from: PaddlePose, body?: PartnerBody): readonly BodySweep[]
  | undefined {
  return state.struck && state.ball.position.z < -0.3 ? body?.(state, from) : undefined;
}

function playBall(
  state: Training,
  remote: boolean,
  player?: PaddleSweep,
  body?: PartnerBody,
): CourtContact[] {
  const from = state.partner;
  state.age++;
  state.partner = trainingPose(state);
  if (state.ball.position.y <= BALL.radius)
    return [];
  const opponent = state.counter ? { from, to: state.partner } : undefined;
  const receiver = state.struck ? opponent : player;
  const paddle = state.bounced && !state.outcome ? receiver : undefined;
  // Keep the rebound visible after the outcome is known. Sample the rig
  // only on the far side and never while the partner is tossing the ball.
  const parts = partnerParts(state, from, body);
  const hits = stepCourtFlight(state.ball, "air", paddle, parts);
  for (const hit of hits) {
    if (!state.outcome)
      observe(state, hit, remote);
  }
  if (!state.outcome)
    checkMiss(state);
  return hits;
}
