import { SIMULATION_HZ, TABLE } from "./world";
import type { TickInput } from "./input";
import type { Vector3 } from "./world";

// Blade centre relative to the player's feet. +X is right, -Z is forward.
// The red face points along local +Z and the handle along -Y. Rotate the
// blade about local Z, then world Y and X, in radians.
export interface PaddlePose {
  position: Vector3;
  roll: number;
  yaw: number;
  pitch: number;
}

export interface PaddleState {
  pose: PaddlePose;
  target: { x: number; z: number };
  forehand: boolean;
  turn: number;
  turnSpeed: number;
  lean: { lateral: number; forward: number };
}

const REST = { x: 0.13, z: -0.33 };
const MAX_STEP = 8 / SIMULATION_HZ;
const TURN_STEP = 1 / (0.15 * SIMULATION_HZ);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function pose(x: number, z: number, turn: number, lean: PaddleState["lean"]): PaddlePose {
  const forward = REST.z - z;
  const wide = Math.abs(x - REST.x);
  const height = TABLE.height + 0.29 + 0.21 * forward - 0.08 * wide * wide;
  const angle = 0.06 + 0.56 * wide - 0.16 * forward;
  const blend = turn * turn * (3 - 2 * turn);
  return {
    position: { x, y: height, z },
    roll: 0.68 + 0.64 * wide + 0.9 * forward,
    yaw: -angle - (Math.PI - 2 * angle) * blend - 0.12 * lean.lateral,
    pitch: 0.11 - 0.72 * forward - 0.13 * lean.forward,
  };
}

export function createPaddle(): PaddleState {
  const lean = { lateral: 0, forward: 0 };
  return {
    pose: pose(REST.x, REST.z, 0, lean),
    target: { ...REST },
    forehand: false,
    turn: 0,
    turnSpeed: 0,
    lean,
  };
}

function follow(delta: number, speed: number): number {
  // Snap tiny residuals so a still mouse holds a completely still blade.
  return Math.abs(delta) < 0.0001 ? delta : delta * speed;
}

function aim(from: number, target: number, motion: number): number {
  // A reversal cancels travel left over from a fast flick.
  return ((target - from) * motion < 0 ? from : target) + motion;
}

export function stepPaddle(state: PaddleState, input: TickInput["paddle"]): void {
  const { target, lean } = state;
  const from = state.pose.position;
  // Clamp the target itself so reversing at a limit never pays back lost motion.
  target.x = clamp(aim(from.x, target.x, 0.00125 * input.right), -0.5, 0.72);
  const reach = target.x - REST.x;
  target.z = clamp(
    aim(from.z, target.z, -0.0011 * input.forward),
    -0.64 + 0.44 * reach * reach,
    -0.18,
  );
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const speed = Math.min(0.65, MAX_STEP / Math.max(MAX_STEP, Math.hypot(dx, dz)));
  const x = from.x + follow(dx, speed);
  const z = from.z + follow(dz, speed);
  lean.lateral += follow(clamp((x - from.x) * SIMULATION_HZ / 3, -1, 1) - lean.lateral, 0.24);
  lean.forward += follow(clamp((from.z - z) * SIMULATION_HZ / 3, -1, 1) - lean.forward, 0.24);

  // Cross the playing elbow before changing sides. A small correction inside
  // the overlap keeps the current face, even with noisy mouse samples.
  if (x > 0.24)
    state.forehand = true;
  else if (x < 0.15)
    state.forehand = false;
  const direction = state.forehand ? 1 : -1;
  state.turnSpeed += (direction - state.turnSpeed) * 0.4;
  state.turn = clamp(state.turn + TURN_STEP * state.turnSpeed, 0, 1);
  if (state.turn === 0 || state.turn === 1)
    state.turnSpeed = 0;
  state.pose = pose(x, z, state.turn, lean);
}
