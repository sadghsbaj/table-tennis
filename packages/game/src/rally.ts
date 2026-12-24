import { stepFootwork } from "./footwork";
import { createPaddle, placePaddle, stepPaddle, type PaddlePose, type PaddleState } from "./paddle";
import { CONTACT_DEPTH, stepReach } from "./reach";
import { READY_DEPTH, type BallState, type PlayerState } from "./state";
import { SIMULATION_HZ } from "./world";
import type { TickInput } from "./input";

export interface RallyControls {
  steadyCamera: boolean;
  manualTurn: boolean;
  centred: boolean;
  block: boolean;
  spin: boolean;
}

export const CLASSIC: Readonly<RallyControls> = Object.freeze({
  steadyCamera: false,
  manualTurn: false,
  centred: false,
  block: false,
  spin: false,
});
export const RALLY: Readonly<RallyControls> = Object.freeze({
  steadyCamera: true,
  manualTurn: true,
  centred: true,
  block: true,
  spin: true,
});

export interface RallyHand {
  paddle: PaddleState;
  blade: PaddlePose;
  stance: number;
  settled: number;
  blockSpeed: number;
  extension: number;
  swipes: number[];
  brushSpeed: number;
  offset: number;
  aiming: number | null;
}

export function createRallyHand(player: PlayerState, controls: RallyControls): RallyHand {
  const paddle = createPaddle(controls.centred);
  return {
    paddle,
    blade: placePaddle(paddle.pose, player.position, player.yaw),
    stance: 0,
    settled: 0,
    blockSpeed: 0,
    extension: 0,
    swipes: [],
    brushSpeed: 0,
    offset: 0,
    aiming: null,
  };
}

export function cancelStroke(hand: RallyHand): void {
  hand.settled = 0;
  hand.blockSpeed = 0;
  hand.swipes.length = 0;
  hand.brushSpeed = 0;
  hand.aiming = null;
}

function approach(blade: PaddlePose, ball: BallState | undefined): number {
  if (!ball || ball.velocity.z <= 0 || ball.position.z <= 0)
    return Infinity;
  // An angled face can meet the ball just past the centre-depth estimate.
  const gap = blade.position.z - ball.position.z;
  return gap < -CONTACT_DEPTH ? Infinity : Math.max(0, (gap - CONTACT_DEPTH) / ball.velocity.z);
}

function inLane(blade: PaddlePose, ball: BallState, seconds: number): boolean {
  const crossing = ball.position.x + seconds * ball.velocity.x;
  return Math.abs(crossing - blade.position.x) <= 0.115;
}

// Only consume lateral travel once a push or settled block is ready.
// A held button leaves free repositioning intact outside the contact lane.
function brushInput(
  hand: RallyHand,
  motion: TickInput["paddle"],
  ball: BallState,
): TickInput["paddle"] {
  const time = approach(hand.blade, ball);
  const pushing = motion.forward > 0 || hand.paddle.recentPush.some(Boolean) || hand.settled >= 12;
  if (
    time > 0.20 ||
    !inLane(hand.blade, ball, time) ||
    hand.paddle.turnSpeed !== 0 ||
    !pushing && hand.aiming === null
  ) {
    hand.swipes.length = 0;
    hand.brushSpeed = 0;
    hand.aiming = null;
    return motion;
  }
  if (hand.aiming === null)
    hand.aiming = hand.paddle.pose.yaw;
  hand.swipes.push(motion.right);
  if (hand.swipes.length > 8)
    hand.swipes.shift();
  // Ignore a one-count backwards wobble during the sideways sweep.
  return { ...motion, forward: Math.max(0, motion.forward), right: 0 };
}

// Accelerate the visible rubber through a short arc at the current depth.
// The same two poses go to both the sweep solver and the renderer.
function brush(hand: RallyHand, blade: PaddlePose, ball: BallState): void {
  const travel = ball.velocity.z / SIMULATION_HZ + hand.blade.position.z - blade.position.z;
  const gap = hand.blade.position.z - ball.position.z - CONTACT_DEPTH;
  if (travel <= 0 || gap > 2 * travel)
    return;
  const sum = hand.swipes.reduce((total, dx) => total + dx, 0);
  const target = 2.4 * Math.max(-1, Math.min(1, sum / 48));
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

function strokeInput(
  hand: RallyHand,
  controls: RallyControls,
  input?: TickInput,
  ball?: BallState,
): TickInput["paddle"] | undefined {
  if (!input || !ball || approach(hand.blade, ball) > 0.20) {
    followThrough(hand, input);
    return input?.paddle;
  }
  let motion = input.paddle;
  const wobble = Math.abs(motion.right) > 2 && motion.forward >= -1;
  if (controls.spin && input.primary.held && !motion.flip && (motion.forward >= 0 || wobble))
    motion = brushInput(hand, motion, ball);
  else {
    hand.aiming = null;
    hand.swipes.length = 0;
    hand.brushSpeed = 0;
  }
  return motion;
}

/** Advance the home player's body and blade one fixed tick. */
export function stepRallyHand(
  hand: RallyHand,
  player: PlayerState,
  controls: RallyControls,
  input?: TickInput,
  ball?: BallState,
): PaddlePose {
  if (controls.manualTurn)
    hand.stance = Math.max(-1, Math.min(1, hand.stance + (input?.turn ?? 0)));
  const stance = controls.manualTurn ? -hand.stance * Math.PI / 15 : undefined;
  const paddle = hand.paddle;
  stepFootwork(player, input?.movement, paddle.pose.position.x, stance);
  const motion = strokeInput(hand, controls, input, ball);
  const previousDepth = paddle.pose.position.z;
  const shoulder = controls.manualTurn ? -0.4 * Math.sin(player.yaw) : 0;
  stepPaddle(paddle, motion, player, shoulder, !controls.spin);
  if (controls.block && motion && ball && approach(hand.blade, ball) <= 0.20)
    block(hand, player, ball, motion, (previousDepth - paddle.pose.position.z) * SIMULATION_HZ);
  if (hand.aiming !== null)
    paddle.pose.yaw = hand.aiming;
  const blade = placePaddle(paddle.pose, player.position, controls.manualTurn ? 0 : player.yaw);
  blade.position.z -= hand.extension;
  stepReach(paddle.assist, { from: hand.blade, to: blade }, input ? ball : undefined);
  if (ball && hand.aiming !== null)
    brush(hand, blade, ball);
  blade.position.x += hand.offset;
  hand.blade = blade;
  return blade;
}
