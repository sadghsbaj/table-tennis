import { stepFootwork } from "./footwork";
import { createPaddle, placePaddle, stepPaddle, type PaddlePose, type PaddleState } from "./paddle";
import { CONTACT_DEPTH, stepReach } from "./reach";
import { READY_DEPTH, type BallState, type PlayerState } from "./state";
import { SIMULATION_HZ } from "./world";
import type { TickInput } from "./input";

export interface RallyControls {
  block: boolean;
}

// One swipe of about 6 cm in paddle space requests full sidespin.
const FULL_SWIPE = 48;
const TURN_ANGLE = Math.PI / 15;

export interface RallyHand {
  paddle: PaddleState;
  blade: PaddlePose;
  stance: number;
  settled: number;
  blockSpeed: number;
  extension: number;
  swipe: number;
  brushSpeed: number;
  offset: number;
  aiming: number | null;
}

export function createRallyHand(player: PlayerState): RallyHand {
  const paddle = createPaddle();
  return {
    paddle,
    blade: placePaddle(paddle.pose, player.position, player.yaw),
    stance: 0,
    settled: 0,
    blockSpeed: 0,
    extension: 0,
    swipe: 0,
    brushSpeed: 0,
    offset: 0,
    aiming: null,
  };
}

export function cancelStroke(hand: RallyHand): void {
  hand.settled = 0;
  hand.blockSpeed = 0;
  hand.swipe = 0;
  hand.brushSpeed = 0;
  hand.aiming = null;
}

function approach(blade: PaddlePose, ball: BallState | undefined): number {
  if (!ball || ball.velocity.z <= 0)
    return Infinity;
  // An angled face can meet the ball just past the centre-depth estimate.
  const gap = blade.position.z - ball.position.z;
  return gap < -CONTACT_DEPTH ? Infinity : Math.max(0, (gap - CONTACT_DEPTH) / ball.velocity.z);
}

function inLane(blade: PaddlePose, ball: BallState, seconds: number): boolean {
  const crossing = ball.position.x + seconds * ball.velocity.x;
  return Math.abs(crossing - blade.position.x) <= 0.115;
}

// LMB reserves the sideways gesture once the incoming ball is within
// lateral reach. Keep the requested brush until contact or cancellation.
// Away from the ball the player can still reach freely with LMB held.
function brushInput(hand: RallyHand, input: TickInput, ball: BallState): TickInput["paddle"] {
  const motion = input.paddle;
  const time = approach(hand.blade, ball);
  // A small vertical wobble during or just after a swipe is common.
  const sideways = Math.abs(motion.forward) <= Math.min(5, Math.abs(motion.right) / 4) ||
    hand.swipe !== 0 && Math.abs(motion.forward) <= 1;
  if (
    !input.primary.held ||
    motion.flip ||
    hand.paddle.turnSpeed !== 0 ||
    motion.forward < 0 && !sideways ||
    !inLane(hand.blade, ball, time)
  ) {
    hand.swipe = 0;
    hand.brushSpeed = 0;
    hand.aiming = null;
    return motion;
  }
  if (hand.aiming === null)
    hand.aiming = hand.paddle.pose.yaw;
  hand.swipe = Math.max(-1, Math.min(1, hand.swipe + motion.right / FULL_SWIPE));
  return { ...motion, forward: sideways ? 0 : motion.forward, right: 0 };
}

// Accelerate the visible rubber through a short arc at the current depth.
// The same two poses go to both the sweep solver and the renderer.
function brush(hand: RallyHand, blade: PaddlePose, ball: BallState): void {
  const travel = ball.velocity.z / SIMULATION_HZ + hand.blade.position.z - blade.position.z;
  const gap = hand.blade.position.z - ball.position.z - CONTACT_DEPTH;
  if (travel <= 0 || gap > 2 * travel)
    return;
  const target = 2.4 * hand.swipe;
  hand.brushSpeed += Math.max(-1.2, Math.min(1.2, target - hand.brushSpeed));
  hand.offset = Math.max(-0.06, Math.min(0.06, hand.offset + hand.brushSpeed / SIMULATION_HZ));
}

// A settled hand can block an easy feed. Supply only the part of its
// forward speed the player has not already provided through the paddle.
function block(
  hand: RallyHand,
  player: PlayerState,
  ball: BallState,
  motion: TickInput["paddle"],
  speed: number,
): void {
  const { paddle, blade } = hand;
  const quiet = motion.forward >= -1 &&
    !motion.flip &&
    Math.abs(motion.right) < 3 &&
    paddle.turnSpeed === 0 &&
    Math.abs(paddle.pose.position.z + 0.33) < 0.035;
  hand.settled = quiet ? hand.settled + 1 : 0;
  const time = approach(blade, ball);
  if (hand.settled < 12 || time > 0.068 || !inLane(blade, ball, time)) {
    hand.blockSpeed = 0;
    return;
  }
  const depth = player.position.z - READY_DEPTH;
  const target = 0.9 + 0.5 * depth + 1.1 * Math.max(0, depth);
  hand.blockSpeed = Math.min(target, hand.blockSpeed + 0.27);
  const support = Math.max(0, hand.blockSpeed - Math.max(0, speed));
  hand.extension = Math.min(0.09, hand.extension + support / SIMULATION_HZ);
}

function recover(distance: number): number {
  return Math.abs(distance) < 0.0001 ? 0 : distance * 0.86;
}

function followThrough(hand: RallyHand, input?: TickInput): void {
  const speed = input && !input.paddle.flip && hand.brushSpeed * input.paddle.right >= 0
    ? hand.brushSpeed * 0.62
    : 0;
  cancelStroke(hand);
  hand.extension = recover(hand.extension);
  if (Math.abs(speed) > 0.25) {
    hand.brushSpeed = speed;
    hand.offset += speed / SIMULATION_HZ;
  } else
    hand.offset = recover(hand.offset);
}

/** Advance the home player's body and blade one fixed tick. */
export function stepRallyHand(
  hand: RallyHand,
  player: PlayerState,
  controls: RallyControls,
  input?: TickInput,
  ball?: BallState,
): PaddlePose {
  hand.stance = Math.max(-1, Math.min(1, hand.stance + (input?.turn ?? 0)));
  const paddle = hand.paddle;
  stepFootwork(player, input?.movement, -hand.stance * TURN_ANGLE);
  const time = approach(hand.blade, ball);
  let motion = input?.paddle;
  if (input && ball && Number.isFinite(time))
    motion = brushInput(hand, input, ball);
  else
    followThrough(hand, input);
  const previousDepth = paddle.pose.position.z;
  const shoulder = -0.4 * Math.sin(player.yaw);
  stepPaddle(paddle, motion, player, shoulder);
  if (controls.block && motion && ball && time <= 0.20)
    block(hand, player, ball, motion, (previousDepth - paddle.pose.position.z) * SIMULATION_HZ);
  if (hand.aiming !== null)
    paddle.pose.yaw = hand.aiming;
  // Pivot around the blade centre so a turn keeps the ball within reach.
  // The wrist follows part of the shoulder angle and rolls the handle.
  const blade = placePaddle(paddle.pose, player.position);
  blade.yaw += player.yaw * 0.4;
  blade.roll += player.yaw * Math.cos(Math.PI * paddle.turn) * 1.4;
  blade.position.z -= hand.extension;
  stepReach(
    paddle.assist,
    { from: hand.blade, to: blade },
    input ? ball : undefined,
    player.velocity,
    player.position.x + shoulder,
  );
  if (ball && hand.aiming !== null)
    brush(hand, blade, ball);
  blade.position.x += hand.offset;
  hand.blade = blade;
  return blade;
}
