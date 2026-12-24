import { stepFootwork } from "./footwork";
import { createPaddle, placePaddle, stepPaddle, type PaddlePose, type PaddleState } from "./paddle";
import { CONTACT_DEPTH, stepReach } from "./reach";
import { READY_DEPTH, type BallState, type PlayerState } from "./state";
import { SIMULATION_HZ } from "./world";
import type { TickInput } from "./input";

export interface RallyControls {
  block: boolean;
}

export interface RallyHand {
  paddle: PaddleState;
  blade: PaddlePose;
  settled: number;
  blockSpeed: number;
  extension: number;
}

export function createRallyHand(player: PlayerState): RallyHand {
  const paddle = createPaddle();
  return {
    paddle,
    blade: placePaddle(paddle.pose, player.position),
    settled: 0,
    blockSpeed: 0,
    extension: 0,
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

function inLane(blade: PaddlePose, ball: BallState, seconds: number): boolean {
  const crossing = ball.position.x + seconds * ball.velocity.x;
  return Math.abs(crossing - blade.position.x) <= 0.115;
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
  // A ready block can flow into a diagonal brush. Keep the same minimum
  // forward speed through that stroke while the ball stays in reach.
  const ready = hand.settled >= 12;
  const reach = -0.33 - paddle.pose.position.z;
  const steady = motion.forward >= -1 &&
    !motion.flip &&
    (ready || Math.abs(motion.right) < 3) &&
    paddle.turnSpeed === 0 &&
    reach > -0.035 &&
    reach < (ready ? 0.13 : 0.035);
  hand.settled = steady ? hand.settled + 1 : 0;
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
  if (!Number.isFinite(time)) {
    cancelStroke(hand);
    hand.extension = recover(hand.extension);
  }
  const previousDepth = paddle.pose.position.z;
  // Turning opens the reach on one side. The wrist keeps its table-relative aim.
  const shoulder = -0.4 * Math.sin(player.yaw);
  stepPaddle(paddle, motion, player, shoulder);
  if (controls.block && motion && ball && time <= 0.3)
    block(hand, player, ball, motion, (previousDepth - paddle.pose.position.z) * SIMULATION_HZ);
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
