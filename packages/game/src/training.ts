import { missedTable, stepCourtFlight, type CourtContact } from "./bounce";
import { createBallMachine, stepBallMachine, type BallMachine } from "./machine";
import { recoverPaddle, type PaddlePose } from "./paddle";
import { partnerPose, planCounter, tossBall, type Counter } from "./partner";
import { stepRallyHand, type RallyControls, type RallyHand } from "./rally";
import { BALL, SIMULATION_HZ } from "./world";
import type { BodySweep } from "./body-contact";
import type { TickInput } from "./input";
import type { PaddleSweep } from "./paddle-contact";
import type { PlayerState } from "./state";

type Outcome = "Miss" | "Too short" | "Net" | "Long" | "Wide" | "Winner" | "Double bounce";

export type PartnerBody = (state: Training, previous: PaddlePose) => readonly BodySweep[];

export interface Training extends BallMachine {
  partner: PaddlePose;
  counter: Counter | undefined;
  bounced: boolean;
  returns: number;
  best: number;
  outcome: Outcome | undefined;
  restartAt: number;
  recovery: { at: number; right: number; forward: number } | undefined;
}

export function createTraining(): Training {
  const feed = createBallMachine();
  return {
    ...feed,
    partner: partnerPose(undefined, feed.age),
    counter: undefined,
    bounced: false,
    returns: 0,
    best: 0,
    outcome: undefined,
    restartAt: 0,
    recovery: undefined,
  };
}

function finish(state: Training, outcome: Outcome): void {
  state.outcome = outcome;
  state.recovery = { at: state.age + 12, right: 0, forward: 0 };
  state.restartAt = state.age + Math.round(0.65 * SIMULATION_HZ);
}

// Allow the follow-through, then bring an idle hand back to centre. A new
// gesture takes priority on its own axis, even after the mouse stops.
export function stepTrainingHand(
  state: Training,
  hand: RallyHand,
  player: PlayerState,
  controls: RallyControls,
  input?: TickInput,
): PaddlePose {
  const { recovery } = state;
  if (recovery && input && state.age >= recovery.at) {
    if (state.age - recovery.at > SIMULATION_HZ / 2)
      state.recovery = undefined;
    else
      recoverPaddle(hand.paddle, recovery, input.paddle, state.age - recovery.at);
  }
  const live = state.age >= 0 && !state.struck && !state.outcome;
  return stepRallyHand(hand, player, controls, input, live ? state.ball : undefined);
}

function land(state: Training, z: number): void {
  if (state.bounced)
    return finish(state, state.struck ? "Winner" : "Double bounce");
  const away = z < 0;
  if (away !== state.struck)
    return finish(state, state.struck ? "Too short" : "Winner");
  state.bounced = true;
  if (state.struck) {
    state.returns++;
    state.best = Math.max(state.best, state.returns);
  }
}

function strike(state: Training): void {
  state.struck = !state.struck;
  state.bounced = false;
  if (state.struck) {
    state.recovery = { at: state.age + 21, right: 0, forward: 0 };
    state.counter = planCounter(state.ball, state.partner, state.age, state.returns, state.feed);
  }
}

function observe(state: Training, hit: CourtContact): void {
  if (hit.kind === "paddle")
    return strike(state);
  if (hit.kind === "body")
    return finish(state, state.bounced ? "Winner" : "Long");
  if (hit.kind === "table" || hit.kind === "edge")
    return land(state, hit.point.z);
  if (hit.kind === "side")
    return finish(state, state.struck ? "Wide" : "Winner");
  const speed = hit.outgoing.velocity.z;
  const through = state.struck ? speed < -0.5 : speed > 0.5;
  if (!through)
    finish(state, state.struck ? "Net" : "Winner");
}

function checkMiss(state: Training): void {
  const ball = state.ball.position;
  const miss = !state.bounced && missedTable(ball);
  const pastPlayer = ball.y <= BALL.radius || ball.z > 2.45 || ball.z < -2.05;
  if (!miss && !pastPlayer)
    return;
  if (!state.struck)
    return finish(state, miss ? "Winner" : "Miss");
  if (state.bounced)
    return finish(state, "Winner");
  if (miss === "wide")
    return finish(state, "Wide");
  // A drive can pass the partner while still high. A ball deflected
  // back past the player never made it to the far end.
  finish(state, ball.z > 0 ? "Too short" : "Long");
}

/** Play one ball until the rally actually ends. Only the receiver can hit,
 * and only after the first bounce on the receiving half. */
export function stepTraining(
  state: Training,
  player?: PaddleSweep,
  body?: PartnerBody,
): CourtContact[] {
  if (state.age < 0) {
    state.partner = partnerPose(undefined, state.age + 1);
    tossBall(state.ball, state.age + 1);
    return stepBallMachine(state);
  }
  if (state.outcome && state.age >= state.restartAt) {
    Object.assign(state, createTraining(), { feed: state.feed + 1, best: state.best });
    return [];
  }
  const from = state.partner;
  state.age++;
  state.partner = partnerPose(state.counter, state.age);
  if (state.ball.position.y <= BALL.radius)
    return [];
  const opponent = state.counter ? { from, to: state.partner } : undefined;
  const receiver = state.struck ? opponent : player;
  const paddle = state.bounced && !state.outcome ? receiver : undefined;
  // Keep the rebound visible after the outcome is known. Sample the rig
  // only on the far side and never while the partner is tossing the ball.
  const parts = state.struck && state.ball.position.z < -0.3 ? body?.(state, from) : undefined;
  const hits = stepCourtFlight(state.ball, "air", paddle, parts);
  for (const hit of hits) {
    if (!state.outcome)
      observe(state, hit);
  }
  if (!state.outcome)
    checkMiss(state);
  return hits;
}
