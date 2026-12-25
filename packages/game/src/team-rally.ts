import { createBot, type Bot } from "./bot";
import { missedTable, stepCourtFlight, type CourtContact, type TeamReceive } from "./bounce";
import { createHomePair, type HomePair } from "./doubles";
import { createBallMachine, FEED_TOPSPIN, FEED_VELOCITY, type BallMachine } from "./machine";
import { awardPoint, opposite, servingSeat, type Difficulty, type Match, type Side } from "./match";
import {
  counterFor,
  intercept,
  partnerPose,
  READY,
  tossBall,
  type Counter,
  type Intercept,
} from "./partner";
import { judgeServe } from "./service";
import { counterMotion, READY_X } from "./stroke";
import { bodyPose, halfTurn, teamBody, type TeamPose } from "./team-body";
import { releaseBot, serverSweep, serving, setupServe, type TeamService } from "./team-service";
import { teammateInput } from "./teammate";
import { obstructed, stepTrainingHand } from "./training";
import { BALL, SIMULATION_HZ, TABLE } from "./world";
import type { BodySweep } from "./body-contact";
import type { TickInput } from "./input";
import type { PaddlePose } from "./paddle";
import type { PaddleSweep, SeatId, SeatSweep } from "./paddle-contact";
import type { RallyControls } from "./rally";
import type { BallState } from "./state";

const WING = TABLE.width / 4;
const HZ = SIMULATION_HZ;

export interface TeamActor {
  id: SeatId;
  home: boolean;
  opening: boolean;
  bot?: Bot;
  counter?: Counter;
  withdrawing?: boolean;
  origin: number;
  lastOrigin: number;
  retreat: number;
  lastRetreat: number;
  blade: PaddlePose;
  previous: PaddlePose;
  pose: TeamPose;
  lastPose: TeamPose;
}

interface Read {
  age: number;
  pace: number;
  front?: Intercept;
  back?: Intercept;
}

export interface TeamRally extends BallMachine {
  difficulty: Difficulty;
  match?: Match;
  service: TeamService | undefined;
  decision?: { at: number; winner?: Side };
  pair: HomePair;
  mate: TeamActor;
  left: TeamActor;
  right: TeamActor;
  localPose: TeamPose;
  phase: TeamReceive["phase"];
  read?: Read;
  recovery: { at: number; right: number; forward: number } | undefined;
  lastHit?: SeatId;
  returns: number;
  best: number;
  outcome?: string;
  restartAt: number;
}

function actor(
  id: SeatId,
  origin: number,
  difficulty: Difficulty,
  age: number,
  opening = false,
): TeamActor {
  const home = id === "home:2";
  const blade = opening ? partnerPose(undefined, age) : READY;
  const pose = bodyPose(blade, origin, home, undefined, age);
  return {
    id,
    home,
    opening,
    bot: createBot(difficulty),
    origin,
    lastOrigin: origin,
    retreat: 0,
    lastRetreat: 0,
    previous: blade,
    blade,
    pose,
    lastPose: pose,
  };
}

const SERVE_X = 0.48;

function startingMate(
  pair: HomePair,
  difficulty: Difficulty,
  age: number,
  previous?: TeamActor,
  match?: Match,
): TeamActor {
  const prepare = match && servingSeat(match) === "home:2";
  const x = prepare ? pair.bot.side * SERVE_X : previous?.origin ?? WING;
  const mate = actor("home:2", x, difficulty, age);
  if (previous && !prepare) {
    mate.retreat = mate.lastRetreat = previous.retreat;
    mate.pose.z += mate.retreat;
    mate.pose.blade.position.z += mate.retreat;
  }
  return mate;
}

function beginRally(
  difficulty: Difficulty,
  feed: number,
  previous?: TeamRally,
  match?: Match,
): TeamRally {
  const pair = createHomePair();
  if (previous) {
    pair.local = previous.pair.local;
    pair.bot.side = previous.pair.bot.side;
  }
  const { player, hand } = pair.local;
  const left = feed % 2 === 1;
  const machine = createBallMachine();
  const age = match ? 0 : machine.age;
  const state: TeamRally = {
    difficulty,
    match,
    service: undefined,
    decision: undefined,
    feed,
    pair,
    age,
    ball: machine.ball,
    struck: match?.server === "player",
    mate: startingMate(pair, difficulty, age, previous?.mate, match),
    left: actor("away:1", -WING, difficulty, age, !match && left),
    right: actor("away:2", WING, difficulty, age, !match && !left),
    localPose: { ...player.position, blade: hand.blade },
    phase: "waiting",
    read: undefined,
    recovery: undefined,
    lastHit: undefined,
    returns: 0,
    best: previous?.best ?? 0,
    outcome: undefined,
    restartAt: 0,
  };
  if (match)
    state.service = setupServe(state, match);
  else {
    state.ball.position.x = left ? -WING : WING;
    tossBall(state.ball, age);
  }
  return state;
}

export function createTeamRally(difficulty: Difficulty = "Medium", feed = 1): TeamRally {
  return beginRally(difficulty, feed);
}

export function createTeamMatch(match: Match): TeamRally {
  return beginRally(match.difficulty, 1, undefined, match);
}

export function teamHand(state: TeamRally, controls: RallyControls, input?: TickInput): PaddlePose {
  const { player, hand } = state.pair.local;
  return stepTrainingHand(state, hand, player, controls, input);
}

function turn(ball: BallState): BallState {
  return {
    position: halfTurn(ball.position),
    velocity: halfTurn(ball.velocity),
    angularVelocity: halfTurn(ball.angularVelocity),
  };
}

function placement(state: TeamRally, actor: TeamActor): number {
  const index = (state.feed + state.returns) % 5;
  const side = index === 1 || index === 2 ? 1 : -1;
  const width = state.difficulty === "Hard" ? 0.43 : 0.37;
  const variation = Math.sin(state.returns * 2.71 + state.feed * 1.27);
  const scatter = state.difficulty === "Medium" ? 0.19 : 0.135;
  const lane = (index === 0 ? 0 : width * side) + scatter * variation;
  return actor.home ? -lane : lane;
}

function schedule(state: TeamRally, bot: TeamActor, shot: Read, target: Intercept): void {
  const observedTicks = state.age - shot.age;
  const ticks = target.ticks - observedTicks;
  if (ticks < 14 || ticks < bot.retreat * HZ / 1.9 + 2)
    return;
  const origin = bot.home ? -bot.origin : bot.origin;
  const plan = counterFor(
    { ...target, ticks },
    bot.blade,
    state.age,
    state.returns,
    state.feed,
    shot.pace,
    bot.bot,
    { origin, lane: placement(state, bot), observedTicks },
  );
  if (!plan)
    return;
  if (bot.home) {
    // Keep the partner's hips outside our stance when reaching across
    // the middle. Preserve the planned contact and extend the arm instead.
    const side = state.pair.bot.side;
    const hips = bot.origin - READY_X - (counterMotion(plan, plan.at)?.dx ?? 0);
    const gap = side * (hips - state.pair.local.player.position.x);
    if (gap < 0.53)
      plan.clearance = -side * Math.min(0.26, 0.53 - gap);
  }
  bot.counter = plan;
}

function arrival(state: TeamRally): void {
  const ball = state.struck ? state.ball : turn(state.ball);
  const floor = state.left.bot?.floor ?? 0.915;
  const front = intercept(ball, floor);
  const shot: Read = { age: state.age, pace: -ball.velocity.z, front };
  if (!state.struck) {
    const depth = Math.max(1.58, state.pair.local.hand.blade.position.z + 0.09);
    shot.back = intercept(ball, floor, Math.min(1.76, depth));
    state.read = shot;
    return;
  }
  state.read = undefined;
  if (!front)
    return;
  const cost = (bot: TeamActor): number => {
    const recovering = Math.max(0, (bot.counter?.at ?? -100) + 35 - state.age);
    return Math.abs(front.ball.position.x - bot.pose.x) + 0.012 * recovering;
  };
  const bot = cost(state.left) <= cost(state.right) ? state.left : state.right;
  schedule(state, bot, shot, front);
}

function shift(bot: TeamActor, x: number): void {
  const distance = x - bot.origin;
  bot.origin += Math.max(-1.6 / HZ, Math.min(1.6 / HZ, distance * 0.105));
}

// Retrace the backswing when the human takes the lane. The pose, blade
// sweep and animation all resolve from the same stroke clock.
function withdraw(mate: TeamActor, age: number, yieldLane: boolean): boolean {
  const plan = mate.counter;
  if (!plan || !mate.withdrawing && (!yieldLane || plan.at <= age + 25))
    return false;
  mate.withdrawing = true;
  plan.at += 2;
  if (plan.at - age >= plan.duration + 1) {
    mate.counter = undefined;
    mate.withdrawing = false;
  }
  return true;
}

function preparingServe(state: TeamRally): boolean {
  return !!state.outcome && !!state.match && servingSeat(state.match) === state.mate.id;
}

function support(state: TeamRally): void {
  const { pair, mate, read } = state;
  if (serving(state, mate))
    return;
  const incoming = !state.service ||
    state.service.phase === "live" ||
    state.service.phase === "second";
  const ball = incoming && state.age >= 0 && !state.struck && !state.outcome
    ? state.ball
    : undefined;
  pair.mate.player.position.x = mate.origin;
  pair.mate.hand.blade = mate.pose.blade;
  const input = teammateInput(pair.bot, pair.mate, pair.local, ball, state.phase === "open");
  const { role, side } = pair.bot;
  if (withdraw(mate, state.age, role === "yield" || !ball))
    return;
  if (mate.counter && state.age < mate.counter.at + 48)
    return;
  const target = role === "cover" ? read?.back : role === "take" ? read?.front : undefined;
  // A staggered save is possible across the seam, but never reach through
  // the player into the far wing.
  const x = pair.local.player.position.x;
  if (target && read && side * (-target.ball.position.x - x) >= -0.08) {
    schedule(state, mate, read, target);
    return;
  }
  if (preparingServe(state))
    return shift(mate, side * SERVE_X);
  const space = Math.max(0.39, Math.min(0.78, side * x + 0.76));
  const guard = mate.origin + input.movement.right * 0.17;
  shift(mate, side * Math.max(space, side * guard));
}

function positionOpponents(state: TeamRally): void {
  const { left, right, age } = state;
  for (const bot of [left, right]) {
    if (serving(state, bot) || age < (bot.counter?.at ?? -Infinity) + 48 || bot.opening && age < 60)
      continue;
    const other = bot === left ? right : left;
    const side = bot === left ? -1 : 1;
    const approach = other.counter && counterMotion(other.counter, other.counter.at);
    const room = other.counter && approach && age < other.counter.at + 35
      ? 0.76 + side * (other.origin + approach.dx)
      : 0;
    shift(bot, side * Math.max(WING, Math.min(room, 0.72)));
  }
}

function sidestep(state: TeamRally): void {
  const { mate, pair } = state;
  const local = pair.local.player.position;
  const dx = Math.abs(mate.origin - READY_X - local.x);
  const close = Math.max(0, Math.min(1, (0.62 - dx) / 0.34));
  const striking = preparingServe(state) ||
    serving(state, mate) ||
    !mate.withdrawing && mate.counter && state.age < mate.counter.at + 36;
  const target = striking ? 0 : close * Math.min(0.68, Math.max(0, local.z - 1.37));
  const rate = striking ? 1.9 : 1.15;
  mate.lastRetreat = mate.retreat;
  mate.retreat += Math.max(-rate / HZ, Math.min(rate / HZ, target - mate.retreat));
}

function moveActors(state: TeamRally): void {
  const actors = [state.mate, state.left, state.right];
  for (const bot of actors)
    bot.lastOrigin = bot.origin;
  support(state);
  positionOpponents(state);
  sidestep(state);
  state.age++;
  for (const bot of actors) {
    bot.previous = bot.blade;
    bot.lastPose = bot.pose;
    const stroke = bot.counter ?? (serving(state, bot) ? state.service?.stroke : undefined);
    bot.blade = stroke || bot.opening ? partnerPose(stroke, state.age) : READY;
    bot.pose = bodyPose(bot.blade, bot.origin, bot.home, bot.counter, state.age);
    bot.pose.z += bot.retreat;
    bot.pose.blade.position.z += bot.retreat;
  }
}

function pointWinner(state: TeamRally, outcome: string): Side | undefined {
  if (outcome === "Let")
    return;
  const striker = state.struck ? "player" : "bot";
  return state.phase === "open" || outcome === "Obstruction" ? striker : opposite(striker);
}

function finish(state: TeamRally, outcome: string): void {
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

function observe(state: TeamRally, hit: CourtContact): void {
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

function sweep(bot: TeamActor): SeatSweep {
  return { seat: bot.id, from: bot.lastPose.blade, to: bot.pose.blade };
}

function bodies(state: TeamRally, local: TeamPose): BodySweep[] | undefined {
  const { position } = state.ball;
  if (Math.abs(position.z) < 1.03 || Math.abs(position.x) > 1.55)
    return;
  const { mate, left, right } = state;
  const parts = (actor: TeamActor): BodySweep[] => teamBody(actor.lastPose, actor.pose);
  return (
    state.struck
      ? [...parts(left), ...parts(right)]
      : [...parts(mate), ...teamBody(local, state.localPose)]
  );
}

function receivers(state: TeamRally, player: PaddleSweep): TeamReceive {
  return {
    team: state.struck ? "away" : "home",
    phase: state.phase,
    paddles: state.struck
      ? [sweep(state.left), sweep(state.right)]
      : [{ ...player, seat: "home:1" }, sweep(state.mate)],
  };
}

function observeServe(state: TeamRally, service: TeamService, hit: CourtContact): void {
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
  if (service.phase === "second" && !service.net)
    arrival(state);
  if (service.phase === "live")
    state.phase = "open";
}

function checkEnd(state: TeamRally): void {
  const { service, age, ball } = state;
  if (service && service.phase !== "live") {
    if (service.phase === "toss" && age > service.at)
      finish(state, "Missed serve");
    else if (missedTable(ball.position) || age > service.at + 2 * HZ)
      finish(state, service.net ? "Serve into net" : "Serve out");
    return;
  }
  const p = ball.position;
  if (Math.abs(p.z) > 2.48 || p.y <= BALL.radius || missedTable(p))
    finish(state, state.phase === "open" ? "Miss" : "Out");
}

function flight(state: TeamRally, player: PaddleSweep, local: TeamPose): CourtContact[] {
  const service = state.service;
  if (service?.phase === "ready")
    return [];
  // A low receive can coincide with the second bounce inside one tick.
  const serving = service && service.phase !== "live";
  const opening = serving && (service.phase !== "second" || service.net);
  const sweep = opening ? serverSweep(state, service, player) : receivers(state, player);
  const parts = !serving || service.phase === "second" ? bodies(state, local) : undefined;
  return stepCourtFlight(state.ball, "air", sweep, parts);
}

function play(state: TeamRally, player: PaddleSweep, local: TeamPose): CourtContact[] {
  const service = state.service;
  const hits = flight(state, player, local);
  for (const hit of hits) {
    if (service && service.phase !== "live")
      observeServe(state, service, hit);
    else
      observe(state, hit);
    if (state.outcome)
      return hits;
  }
  if (state.lastHit && hits.some((hit) => hit.kind === "paddle"))
    arrival(state);
  checkEnd(state);
  return hits;
}

export function stepTeamRally(state: TeamRally, player: PaddleSweep): CourtContact[] {
  if (state.match?.winner)
    return [];
  if (state.outcome && state.age >= state.restartAt) {
    Object.assign(state, beginRally(state.difficulty, state.feed + 1, state, state.match));
    return [];
  }
  const local = state.localPose;
  state.localPose = { ...state.pair.local.player.position, blade: player.to };
  releaseBot(state);
  moveActors(state);
  if (state.age <= 0) {
    tossBall(state.ball, state.age);
    if (state.age === 0) {
      state.ball.velocity = { ...FEED_VELOCITY };
      state.ball.angularVelocity.x = FEED_TOPSPIN;
      arrival(state);
    }
    return [];
  }
  if (!state.outcome)
    return play(state, player, local);
  return state.ball.position.y > BALL.radius ? stepCourtFlight(state.ball) : [];
}
