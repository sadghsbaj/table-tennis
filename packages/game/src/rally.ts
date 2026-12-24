import { stepFootwork } from "./footwork";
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
    settled: 0,
    blockSpeed: 0,
    extension: 0,
    extensionStep: 0,
  };
}

export function cancelStroke(hand: RallyHand): void {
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
  const target = blockSpeed(player, ready, carry);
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
  const { x, z } = paddle.pose.position;
  const room = Math.max(0, forwardReach(x, shoulder) + z);
  if (controls.block && motion && ball && time <= 0.3)
    block(hand, player, ball, motion, (previousDepth - z) * SIMULATION_HZ, room);
  hand.extension = Math.min(hand.extension, room);
  hand.extensionStep = hand.extension - previousExtension;
  const blade = placePaddle(paddle.pose, player.position);
  blade.position.z -= hand.extension;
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
