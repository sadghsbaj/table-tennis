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
const MAX_EXTENSION = 0.14;
const SETTLE_TICKS = Math.round(0.1 * SIMULATION_HZ);

export interface RallyControls {
  block: boolean;
}

export interface RallyHand {
  paddle: PaddleState;
  blade: PaddlePose;
  prepared: number;
  touch: number;
  settled: number;
  blockSpeed: number;
  extension: number;
  extensionStep: number;
}

export function createRallyHand(player: PlayerState): RallyHand {
  const paddle = createPaddle();
  return {
    paddle,
    blade: placePaddle(paddle.pose, player.position),
    prepared: 0,
    touch: 0,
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

// A steady hand blocks the incoming ball. Let the player take pace off by
// drawing back, fading support between 5.5 and 10 cm behind the ready hand.
function readiness(hand: RallyHand): number {
  const reach = -0.33 - hand.paddle.pose.position.z;
  hand.settled = reach > -0.1 ? Math.min(SETTLE_TICKS, hand.settled + 1) : 0;
  const settled = Math.max(0, 2 * hand.settled / SETTLE_TICKS - 1);
  return settled * Math.max(0, Math.min(1, (reach + 0.1) / 0.045));
}

function blockSpeed(player: PlayerState, ready: number, carry: number): number {
  const depth = player.position.z - READY_DEPTH;
  const back = Math.max(0, depth);
  const pace = 0.9 + 0.5 * depth + 1.1 * back;
  // The farther back the player is still stepping, the more the forward
  // swing has to cover before it can return a falling ball.
  const retreat = Math.max(0, player.velocity.z) * (1 + 0.8 * back);
  const brace = Math.max(ready, Math.min(1, carry));
  return Math.max(ready * pace, Math.min(pace, carry)) + retreat * brace;
}

// A late sideways brush can play a short angle once the blade is in
// position. Freeze preparation for the last 80 ms so that a reach across
// the court cannot become a drop shot just as the ball arrives.
function sideBrush(hand: RallyHand, ball: BallState, time: number): number {
  const { lean, target } = hand.paddle;
  if (time > 0.082) {
    const steady = Math.abs(lean.lateral) < 0.24 && Math.abs(lean.forward) < 0.2;
    const aligned = steady && inLane(hand.blade, ball, time, 0.065);
    hand.prepared = Math.max(0, Math.min(1, hand.prepared + (aligned ? 0.15 : -0.25)));
  }
  const sideways = Math.max(0, 1 - Math.abs(lean.forward) / 0.37);
  const neutral = Math.max(0, Math.min(1, (target.z + 0.44) / 0.07));
  return hand.prepared * Math.tanh(lean.lateral * 3) * sideways * neutral;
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
  const cushion = 0.018 +
    0.34 * swing +
    1.04 * front +
    2.8 * back * (FOOTWORK.far - player.position.z);
  return (0.72 * offset ** 2 - cushion) * Math.abs(hand.touch);
}

function block(
  hand: RallyHand,
  player: PlayerState,
  ball: BallState,
  motion: TickInput["paddle"],
  speed: number,
  room: number,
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
  const target = Math.max(
    0,
    blockSpeed(player, ready, carry) + touchAdjustment(hand, player, ball),
  );
  const ramp = 0.27 + 0.09 * Math.max(0, player.velocity.z);
  hand.blockSpeed = Math.min(target, Math.max(hand.blockSpeed, speed) + ramp);
  if (!hand.blockSpeed)
    return;
  // Supply only the missing speed. Ease out over the final 5 cm of reach
  // rather than dropping the whole block as the arm straightens.
  const support = Math.max(0, hand.blockSpeed - Math.max(-0.25, speed));
  const reserve = room - hand.extension;
  const weight = Math.max(0, Math.min(1, reserve / 0.05));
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

/** Advance the home player's body and blade one fixed tick. */
export function stepRallyHand(
  hand: RallyHand,
  player: PlayerState,
  controls: RallyControls,
  input?: TickInput,
  ball?: BallState,
): PaddlePose {
  const paddle = hand.paddle;
  stepFootwork(player, input?.movement, input?.turn);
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
  // Turning opens the reach on one side. The wrist keeps its table-relative aim.
  const shoulder = -0.4 * Math.sin(player.yaw);
  const receiving = ball && time < KEEP_FACE_SECONDS && inLane(hand.blade, ball, time, REACH_LIMIT);
  stepPaddle(paddle, motion, player, shoulder, receiving);
  updateTouch(hand, controls.block && motion && paddle.turnSpeed === 0 ? ball : undefined, time);
  const { x, z } = paddle.pose.position;
  const room = Math.max(0, forwardReach(x, shoulder) + z);
  if (controls.block && motion && ball && time <= 0.3)
    block(hand, player, ball, motion, (previousDepth - z) * SIMULATION_HZ, room);
  hand.extension = Math.min(hand.extension, room);
  hand.extensionStep = hand.extension - previousExtension;
  const blade = placePaddle(paddle.pose, player.position);
  blade.position.z -= hand.extension;
  // A falling ball from deeper in the court needs a smaller angle.
  const depth = player.position.z - READY_DEPTH;
  blade.yaw -= (0.155 - 0.13 * depth) * hand.touch;
  blade.pitch -= (0.012 + 0.26 * Math.min(0, depth)) * Math.abs(hand.touch);
  stepReach(
    paddle.assist,
    { from: hand.blade, to: blade },
    input ? ball : undefined,
    player.velocity,
    player.position.x + shoulder,
  );
  hand.blade = blade;
  return blade;
}
