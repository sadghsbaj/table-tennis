import { FOOTWORK, stepFootwork } from "./footwork";
import {
  createPaddle,
  forwardReach,
  LEAN_SPEED,
  placePaddle,
  stepPaddle,
  type PaddlePose,
  type PaddleState,
} from "./paddle";
import { CONTACT_DEPTH, REACH_LIMIT, stepReach } from "./reach";
import { READY_DEPTH, type BallState, type PlayerState } from "./state";
import { SIMULATION_HZ } from "./world";
import type { TickInput } from "./input";

// Allow a 150 ms turn and a short settle before the incoming ball arrives.
const KEEP_FACE_SECONDS = 0.26;
const LAST_TURN_SECONDS = 0.2;
const BRUSH_WINDOW = 0.105;
const MAX_EXTENSION = 0.14;
const SETTLE_TICKS = Math.round(0.1 * SIMULATION_HZ);

export interface RallyControls {
  block: boolean;
  /** Both seats of a two-input match use the same receive mechanics. */
  duel?: boolean;
  incomingServe?: BallState;
}

export interface RallyHand {
  paddle: PaddleState;
  blade: PaddlePose;
  prepared: number;
  touch: number;
  pressure: number;
  inward: number;
  settled: number;
  blockSpeed: number;
  extension: number;
  extensionStep: number;
  guardYaw?: number;
}

export function createRallyHand(player: PlayerState): RallyHand {
  const paddle = createPaddle();
  return {
    paddle,
    blade: placePaddle(paddle.pose, player.position),
    prepared: 0,
    touch: 0,
    pressure: 0,
    inward: 0,
    settled: 0,
    blockSpeed: 0,
    extension: 0,
    extensionStep: 0,
  };
}

export function cancelStroke(hand: RallyHand): void {
  hand.prepared = 0;
  hand.settled = 0;
  hand.blockSpeed = 0;
}

function approach(blade: PaddlePose, ball: BallState | undefined): number {
  if (!ball || ball.velocity.z <= 0)
    return Infinity;
  // An angled face can meet the ball just past the centre-depth estimate.
  const gap = blade.position.z - ball.position.z;
  return gap < -CONTACT_DEPTH ? Infinity : Math.max(0, (gap - CONTACT_DEPTH) / ball.velocity.z);
}

function inLane(blade: PaddlePose, ball: BallState, seconds: number, reach: number): boolean {
  const crossing = ball.position.x + seconds * ball.velocity.x;
  return Math.abs(crossing - blade.position.x) <= reach;
}

// A late sidestep can still put the ball in reach. Don't start a 150 ms
// automatic turn mid-step, even before the receiving bounce. Manual wins.
function holdTurn(controls: RallyControls, blade: PaddlePose, time: number): boolean {
  if (!controls.duel)
    return false;
  const arrival = controls.incomingServe ? approach(blade, controls.incomingServe) : time;
  return arrival < LAST_TURN_SECONDS;
}

// A steady hand blocks the incoming ball. Let the player take pace off by
// drawing back, fading support between 5.5 and 10 cm behind the ready hand.
function readiness(hand: RallyHand): number {
  const reach = -0.33 - hand.paddle.pose.position.z;
  hand.settled = reach > -0.1 ? Math.min(SETTLE_TICKS, hand.settled + 1) : 0;
  const settled = Math.max(0, 2 * hand.settled / SETTLE_TICKS - 1);
  return settled * fraction((reach + 0.1) / 0.045);
}

function fraction(value: number): number {
  return Math.max(0, Math.min(1, value));
}

// Fast topspin kicks up off the rubber. Set the wrist on approach and
// let it unwind after contact so the visible blade never snaps open.
function prepareWrist(hand: RallyHand, ball: BallState | undefined): void {
  // Scale from an ordinary rally ball to a fast drive after its bounce
  // (rad/s and m/s). A slow spinning ball alone still needs the full block.
  const spin = ball ? fraction((ball.angularVelocity.x - 180) / 115) : 0;
  const speed = ball ? fraction((ball.velocity.z - 3.3) / 1.8) : 0;
  // Allow for the incoming sideways drift as the blade moves into line.
  const inward = ball ? 0.4 * ball.position.x + 0.075 * ball.velocity.x : 0;
  const response = ball ? 0.4 : 0.2;
  hand.pressure += (Math.min(spin, speed) - hand.pressure) * response;
  hand.inward += (Math.max(-0.3, Math.min(0.3, inward)) - hand.inward) * response;
}

function blockSpeed(player: PlayerState, ready: number, carry: number, load: number): number {
  const depth = player.position.z - READY_DEPTH;
  const back = Math.max(0, depth);
  const pace = 0.9 - 0.54 * load + 0.5 * depth + 1.1 * back;
  // The farther back the player is still stepping, the more the forward
  // swing has to cover before it can return a falling ball.
  const retreat = Math.max(0, player.velocity.z) * (1 + 0.8 * back);
  const brace = Math.max(ready, Math.min(1, carry));
  return Math.max(ready * pace, Math.min(pace, carry)) + retreat * brace;
}

// A late sideways brush can play a short angle once the blade is in
// position. Freeze preparation for the final swipe so that a reach across
// the court cannot become a drop shot just as the ball arrives.
function sideBrush(hand: RallyHand, ball: BallState, time: number): number {
  const { lean, target } = hand.paddle;
  if (time > BRUSH_WINDOW) {
    const steady = Math.abs(lean.lateral) < 0.24 && Math.abs(lean.forward) < 0.2;
    const aligned = steady && inLane(hand.blade, ball, time, 0.065);
    hand.prepared = fraction(hand.prepared + (aligned ? 0.15 : -0.25));
  }
  const sideways = fraction(1 - (lean.forward / 0.15) ** 2);
  const neutral = fraction((target.z + 0.44) / 0.07);
  return hand.prepared * Math.tanh(lean.lateral * 9) * sideways * neutral;
}

function updateTouch(hand: RallyHand, ball: BallState | undefined, time: number): void {
  const brush = ball && time <= 0.25 ? sideBrush(hand, ball, time) : 0;
  // Carry a slowing wrist through contact. Follow a reversal immediately.
  const easing = brush * hand.touch >= 0 && Math.abs(brush) < Math.abs(hand.touch);
  const hold = ball && time < 0.09 && time > 0 && easing && hand.paddle.lean.forward < 0.18;
  const rate = !ball || time > 0.25 ? 0.22 : hold ? 0.035 : 0.72;
  hand.touch += (brush - hand.touch) * rate;
  if (Math.abs(hand.touch) < 0.0001)
    hand.touch = 0;
}

// Soften the block as the brush adds speed. Off-centre contact transfers
// less energy, so leave more support towards the rim.
function touchAdjustment(hand: RallyHand, player: PlayerState, ball: BallState): number {
  if (!hand.touch)
    return 0;
  const { paddle, blade } = hand;
  const x = paddle.pose.position.x + player.position.x + paddle.assist.x;
  const offset = Math.min(1, Math.abs(x - ball.position.x) / 0.08);
  const swing = Math.min(1.7, Math.abs(x - blade.position.x) * SIMULATION_HZ);
  const front = Math.max(0, READY_DEPTH - player.position.z);
  const back = Math.max(0, player.position.z - READY_DEPTH);
  const cushion = 0.05 +
    0.31 * swing +
    1.04 * front +
    2.8 * back * (FOOTWORK.far - player.position.z);
  const turn = Math.abs(hand.touch);
  return (0.78 * offset ** 2 + 0.145 * turn - cushion) * turn;
}

// A slow, falling ball supplies little rebound. Carry a deliberate push
// forward by up to 0.6 m/s. Keep a passive block or a brush short.
function fallingPush(ball: BallState, carry: number, touch: number): number {
  const slow = fraction((3.75 - ball.velocity.z) / 1.75);
  const fall = fraction((-ball.velocity.y - 0.45) / 0.94);
  const push = fraction((carry - 0.06) / 0.44);
  return 0.6 * slow * fall * push * (1 - Math.abs(touch));
}

function block(
  hand: RallyHand,
  player: PlayerState,
  ball: BallState,
  motion: TickInput["paddle"],
  speed: number,
  room: number,
  duel?: boolean,
): void {
  const { paddle, blade } = hand;
  if (motion.forward < -5 || speed < -0.75 || motion.flip || paddle.turnSpeed !== 0)
    return cancelStroke(hand);
  const ready = readiness(hand);
  const time = approach(blade, ball);
  if (time > 0.068 || !inLane(blade, ball, time, 0.115)) {
    hand.blockSpeed = 0;
    return;
  }
  // Wrist lean already follows recent forward speed. Carry a slowing push
  // through the last few ticks, even when the feet are moving backwards.
  const carry = Math.max(0, paddle.lean.forward * LEAN_SPEED);
  const follow = duel ? ready * fallingPush(ball, carry, hand.touch) : 0;
  const target = Math.max(
    0,
    blockSpeed(player, ready, carry, hand.pressure) + touchAdjustment(hand, player, ball) + follow,
  );
  const ramp = 0.27 + 0.09 * Math.max(0, player.velocity.z);
  hand.blockSpeed = Math.min(target, Math.max(hand.blockSpeed, speed) + ramp);
  if (!hand.blockSpeed)
    return;
  // Supply only the missing speed. Ease out over the final 5 cm of reach
  // rather than dropping the whole block as the arm straightens.
  const support = Math.max(0, hand.blockSpeed - Math.max(-0.25, speed));
  const reserve = room - hand.extension;
  const weight = fraction(reserve / 0.05);
  hand.extension = Math.min(MAX_EXTENSION, hand.extension + support * weight / SIMULATION_HZ);
}

function releaseBlock(hand: RallyHand): void {
  // Critically damp the arm after a block. Keep a little forward momentum
  // through impact, then return without overshoot.
  const decay = 0.75;
  const step = decay ** 2 * hand.extensionStep - (1 - decay) ** 2 * hand.extension;
  const next = hand.extension + step;
  hand.extension = next < 0.0001 ? 0 : Math.min(MAX_EXTENSION, next);
}

// A prepared sideways swipe pivots around the grip. A forward stroke,
// backswing or late reach still gets the full travel of the mouse.
function compactSweep(hand: RallyHand, motion: TickInput["paddle"]): TickInput["paddle"] {
  if (!motion.right || !hand.prepared)
    return motion;
  const sideways = fraction((1 - Math.abs(motion.forward / motion.right)) * 3);
  const neutral = fraction((-hand.paddle.target.z - 0.24) / 0.07);
  const travel = 1 - 0.6 * hand.prepared * sideways * neutral;
  return { ...motion, right: motion.right * travel };
}

function angleWrist(hand: RallyHand, blade: PaddlePose, depth: number): void {
  const { touch, pressure, inward } = hand;
  const amount = Math.abs(touch);
  // From wide, the incoming ball already carries across the sideline.
  // Turn farther on a cross-court brush and less down the line.
  const turn = (0.26 - 0.13 * depth) * (1 - 0.39 * pressure);
  const steady = fraction(1 - Math.abs(hand.paddle.lean.forward) / 0.4);
  const yaw = inward * Math.max(amount, 0.22 * pressure * steady) - turn * touch;
  blade.yaw += yaw;

  // A strong push already closes the face. Keep more loft on sharp
  // angles to carry the extra distance to the net.
  const block = fraction((0.82 - hand.paddle.lean.forward) / 0.5);
  const close = (0.16 + 0.22 * depth + 0.64 * Math.max(0, depth)) * pressure * block;
  blade.pitch -= close * (1 + (0.96 - 0.4 * pressure) * amount);
  blade.pitch -= (0.012 + 0.26 * Math.min(0, depth)) * amount;
  blade.pitch += Math.max(0, Math.abs(yaw) - 0.24) * 0.49;
}

// On a wide block the wrist turns slightly against the running step and
// the lateral speed of the rubber. Give back control for a drive or brush.
function steadyBlock(
  hand: RallyHand,
  player: PlayerState,
  blade: PaddlePose,
  receiving: boolean,
): number {
  const { lean } = hand.paddle;
  const neutral = (1 - hand.prepared) *
    fraction(1 - 2 * Math.abs(hand.touch) - 2 * Math.max(0, lean.forward));
  const turn = 0.34 * lean.lateral + 0.04 * player.velocity.x + 0.26 * hand.inward;
  const goal = receiving ? Math.max(-0.39, Math.min(0.39, turn)) * neutral : 0;
  const yaw = hand.guardYaw ?? 0;
  const change = (goal - yaw) * (goal ? 0.5 : 0.22);
  hand.guardYaw = Math.abs(goal - yaw) < 0.0001
    ? goal
    : yaw + Math.max(-0.1, Math.min(0.1, change));
  blade.yaw += hand.guardYaw;
  return neutral;
}

function coverBall(
  hand: RallyHand,
  player: PlayerState,
  controls: RallyControls,
  blade: PaddlePose,
  ball: BallState | undefined,
  receiving: boolean,
): void {
  const guard = controls.duel && controls.block;
  const preview = guard ? controls.incomingServe : undefined;
  const brake = guard ? steadyBlock(hand, player, blade, receiving) : 0;
  stepReach(
    hand.paddle.assist,
    { from: hand.blade, to: blade },
    ball ?? preview,
    player.velocity,
    player.position.x,
    guard ? { heightOnly: !!preview, brake } : undefined,
  );
}

// Lean from the hips on a deliberate reach at the table. Both the
// visible paddle and the collision sweep use this same lowered pose.
function leanOverTable(
  blade: PaddlePose,
  feet: number,
  arm: number,
  controls: RallyControls,
): void {
  if (!controls.duel)
    return;
  const near = fraction((FOOTWORK.near + 0.18 - feet) / 0.18);
  const lean = near * fraction((arm - 0.49) / 0.15);
  blade.position.z -= lean * 0.18;
  blade.position.y -= lean * 0.06;
}

/** Advance the home player's body and blade one fixed tick. */
export function stepRallyHand(
  hand: RallyHand,
  player: PlayerState,
  controls: RallyControls,
  input?: TickInput,
  ball?: BallState,
): PaddlePose {
  const paddle = hand.paddle;
  stepFootwork(player, input?.movement);
  const time = approach(hand.blade, ball);
  // Every mouse sample drives the blade. Tangential contact velocity and
  // rubber friction supply spin, including on an ordinary diagonal stroke.
  const motion = input?.paddle;
  const previousExtension = hand.extension;
  if (!Number.isFinite(time)) {
    cancelStroke(hand);
    releaseBlock(hand);
  }
  const previousDepth = paddle.pose.position.z;
  const receiving = ball && time < KEEP_FACE_SECONDS && inLane(hand.blade, ball, time, REACH_LIMIT);
  const blocking = controls.block ? motion : undefined;
  const ready = blocking && receiving && paddle.turnSpeed === 0 && !blocking.flip;
  const swing = ready && time <= BRUSH_WINDOW ? compactSweep(hand, blocking) : motion;
  stepPaddle(paddle, swing, player, receiving || holdTurn(controls, hand.blade, time));
  const incoming = ready && time < 0.16 ? ball : undefined;
  prepareWrist(hand, incoming);
  updateTouch(hand, blocking && paddle.turnSpeed === 0 ? ball : undefined, time);
  const { x, z } = paddle.pose.position;
  const room = Math.max(0, forwardReach(x) + z);
  if (blocking && ball && time <= 0.3)
    block(hand, player, ball, blocking, (previousDepth - z) * SIMULATION_HZ, room, controls.duel);
  hand.extension = Math.min(hand.extension, room);
  hand.extensionStep = hand.extension - previousExtension;
  const blade = placePaddle(paddle.pose, player.position);
  blade.position.z -= hand.extension;
  leanOverTable(blade, player.position.z, -z, controls);
  angleWrist(hand, blade, player.position.z - READY_DEPTH);
  coverBall(hand, player, controls, blade, input ? ball : undefined, !!incoming);
  hand.blade = blade;
  return blade;
}
