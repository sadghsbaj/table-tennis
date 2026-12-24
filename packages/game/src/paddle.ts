import { READY_DEPTH, type PlayerState } from "./state";
import { SIMULATION_HZ, TABLE, type Vector3 } from "./world";
import type { TickInput } from "./input";

// Blade centre relative to the player's feet. +X is right, -Z is forward.
// The red face points along local +Z and the handle along -Y. Rotate the
// blade about local Z, then world Y and X, in radians.
export interface PaddlePose {
  position: Vector3;
  roll: number;
  yaw: number;
  pitch: number;
}

/** Place a reach pose in court coordinates for both physics and rendering. */
export function placePaddle(pose: PaddlePose, feet: Vector3, yaw = 0): PaddlePose {
  const { x, y, z } = pose.position;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    ...pose,
    position: { x: feet.x + c * x + s * z, y: feet.y + y, z: feet.z + c * z - s * x },
    yaw: pose.yaw + yaw,
    pitch: c < 0 ? -pose.pitch : pose.pitch,
  };
}

export interface PaddleState {
  pose: PaddlePose;
  assist: { x: number; y: number };
  target: { x: number; z: number };
  forehand: boolean;
  manual: boolean;
  turn: number;
  turnSpeed: number;
  lean: { lateral: number; forward: number };
  driveLift: number;
  intent: { lateral: number; forward: number };
  recentPush: [number, number, number];
  recentSweep: [number, number, number];
  stroke: { remaining: number; pullback: number; restX: number } | null;
}

const REST = { x: 0.13, z: -0.33 };
const NEW_GESTURE = 5; // sensitivity-adjusted mouse counts, per axis
const CORRECTION = 0.006; // m per tick
const MAX_STEP = 8 / SIMULATION_HZ;
export const LEAN_SPEED = 3; // m/s for full wrist lean
const TURN_STEP = 1 / (0.15 * SIMULATION_HZ);
const RECOVERY_TICKS = Math.round(0.15 * SIMULATION_HZ);
const PUSH_THRESHOLD = 0.007;
const PULLBACK = 0.018;
const REPOSITION = 0.02;
// Keep either face available across the full width of a central contact.
const FOREHAND_AT = 0.24;
const BACKHAND_AT = -0.1;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lateralReach(x: number, shoulder: number): number {
  return clamp(x, shoulder - 0.5, shoulder + 0.72);
}

export function forwardReach(x: number, shoulder: number): number {
  const across = x - REST.x - shoulder;
  return 0.64 - 0.44 * across * across;
}

// Take the rising ball with a closed face near the table. Further back,
// open the wrist for a falling ball and close it more on a drive.
function wristPitch(depth: number, retreat: number, forward: number, lean: number): number {
  const back = Math.max(0, depth);
  const ready = 0.015 + depth * (depth > 0 ? 1.125 : 0.58);
  const step = (0.062 + 0.16 * back) * retreat;
  const drive = (0.135 + 0.34 * depth) * lean;
  return clamp(ready + step - 0.56 * forward - drive, -0.22, 0.53);
}

function pose(
  x: number,
  z: number,
  turn: number,
  lean: PaddleState["lean"],
  player?: PlayerState,
): PaddlePose {
  const forward = REST.z - z;
  const wide = Math.abs(x - REST.x);
  const depth = player ? Math.abs(player.position.z) - READY_DEPTH : 0;
  const retreat = player ? Math.sign(player.position.z) * player.velocity.z : 0;
  // Lower the ready hand on either side of the usual contact height.
  const height = TABLE.height + 0.325 - 0.5 * depth * depth + 0.21 * forward - 0.08 * wide * wide;
  // Both rubbers face straight ahead in the middle. Turn inwards at wide
  // reaches and use the lateral part of a push to steer either face.
  const inward = 0.5 * (x - clamp(x, -0.25, 0.25));
  const steering = (0.12 + 0.26 * Math.max(0, lean.forward)) * lean.lateral;
  const blend = turn * turn * (3 - 2 * turn);
  return {
    position: { x, y: height, z },
    roll: 0.68 + 0.64 * wide + 0.9 * forward,
    yaw: -Math.PI * blend + inward - steering,
    pitch: wristPitch(depth, retreat, forward, lean.forward),
  };
}

export function createPaddle(): PaddleState {
  const lean = { lateral: 0, forward: 0 };
  const x = 0;
  return {
    pose: pose(x, REST.z, 0, lean),
    assist: { x: 0, y: 0 },
    target: { x, z: REST.z },
    forehand: false,
    manual: false,
    turn: 0,
    turnSpeed: 0,
    lean,
    driveLift: 0,
    intent: { lateral: 0, forward: 0 },
    recentPush: [0, 0, 0],
    recentSweep: [0, 0, 0],
    stroke: null,
  };
}

function follow(delta: number, speed: number): number {
  // Snap tiny residuals so a still mouse holds a completely still blade.
  return Math.abs(delta) < 0.0001 ? delta : delta * speed;
}

// Accumulate small movements in the same direction. Once the player
// takes over an axis, keep it under their control for the rest of the stroke.
function trackMotion(last: number, sample: number): number {
  return Math.abs(last) >= NEW_GESTURE ? last : last * 0.86 + sample;
}

export function recoverPaddle(
  { target }: PaddleState,
  reposition: TickInput["paddle"],
  motion: TickInput["paddle"],
  elapsed: number,
): void {
  // Ease into recovery over 100 ms instead of snapping back after a drive.
  const rate = 0.14 * Math.min(1, (elapsed + 1) / (0.1 * SIMULATION_HZ));
  reposition.right = trackMotion(reposition.right, motion.right);
  reposition.forward = trackMotion(reposition.forward, motion.forward);
  if (Math.abs(reposition.right) < NEW_GESTURE)
    target.x += follow(-target.x, rate);
  if (Math.abs(reposition.forward) < NEW_GESTURE)
    target.z += follow(REST.z - target.z, rate);
}

function aim(from: number, target: number, motion: number): number {
  // Cancel travel left over from a flick, but preserve millimetre corrections.
  return (Math.abs(target - from) > 0.002 && (target - from) * motion < 0 ? from : target) + motion;
}

// Averaging over two and then three ticks evens out mouse packets arriving
// every 2 or 3 ticks. Filter both axes of a stroke in the same time window.
function smooth(history: PaddleState["recentPush"], motion: number): number {
  const [last, previous, oldest] = history;
  history[2] = previous;
  history[1] = last;
  history[0] = motion;
  return (motion + 2 * last + 2 * previous + oldest) / 6;
}

function sweepTravel(state: PaddleState, right: number, forward: number): number {
  const history = state.recentSweep;
  if (right * (history[0] + history[1] + history[2]) < 0)
    history.fill(0);
  if (forward <= 0.0015 && !history.some(Boolean))
    return right;
  return smooth(history, right);
}

function pushTravel(history: PaddleState["recentPush"], motion: number): number {
  // Filter small corrections symmetrically. Clearing every negative
  // packet would throw away queued forward travel and pull a still hand back.
  if (motion < -CORRECTION || motion < 0 && history.some((v) => v > CORRECTION)) {
    history.fill(0);
    return motion;
  }
  const speed = smooth(history, motion) * SIMULATION_HZ;
  // Keep the fine control of a push. A fast flick uses more of the
  // remaining arm travel. Both transitions are continuous.
  const push = Math.min(speed, 0.84 + 0.17 * speed);
  return (push + 0.2 * Math.max(0, speed - 7)) / SIMULATION_HZ;
}

// Brush up and close the face on a fast drive. Use the actual movement
// of the blade after filtering and reach limits, excluding footsteps.
function drive(state: PaddleState, speed: number, depth: number): void {
  const effort = Math.max(0, speed - 2);
  const amount = Math.min(1, effort / 3.35);
  const { pose } = state;
  const forward = REST.z - pose.position.z;
  // Leave the face more open behind the end line for a falling ball.
  const pitch = -0.22 - 0.14 * forward + depth * (depth > 0 ? 0.35 : 0.07);
  pose.pitch += (pitch - pose.pitch) * amount * (2 - amount);

  // Keep the swing low over the deck. Carry the rise through contact
  // and let it decay again as the hand slows down.
  const rise = effort * Math.max(0, 0.3 + 0.8 * Math.min(0, depth));
  state.driveLift = Math.min(0.10, state.driveLift * 0.90 + rise / SIMULATION_HZ);
  pose.position.y += state.driveLift;
}

// Measure mouse travel in metres before the reach limit can turn sideways
// motion into a false pullback. Judge direction and speed independently.
function isPush(intent: PaddleState["intent"], right: number, forward: number): boolean {
  intent.forward = Math.max(0, 0.75 * intent.forward + forward);
  intent.lateral = 0.75 * intent.lateral + Math.abs(right);
  return forward > 0 && intent.forward >= PUSH_THRESHOLD && intent.forward >= 0.65 * intent.lateral;
}

function commitFace(state: PaddleState, forehand: boolean): void {
  state.forehand = forehand;
  if (forehand ? state.turnSpeed < 0 : state.turnSpeed > 0)
    state.turnSpeed = 0;
}

function holdFace(state: PaddleState, right: number, forward: number, receiving: boolean): boolean {
  const pushing = isPush(state.intent, right, forward);
  if (!state.stroke) {
    if (!pushing && !receiving)
      return false;
    // If the elbow threshold was crossed a moment ago, finish towards the
    // face still visible to the player. Never hold the blade halfway through.
    if (pushing)
      commitFace(state, state.turn >= 0.5);
    state.stroke = { remaining: RECOVERY_TICKS, pullback: 0, restX: state.target.x };
  }
  const stroke = state.stroke;
  const continuing = stroke.remaining > 0 && forward > 0.0015;
  if (pushing || continuing || receiving)
    stroke.remaining = RECOVERY_TICKS;
  stroke.pullback = receiving ? 0 : Math.max(0, stroke.pullback - forward);
  if (stroke.remaining > 0) {
    stroke.remaining--;
    stroke.restX = state.target.x;
  }
  // Time alone must never flip a stationary paddle.
  if (stroke.pullback < PULLBACK && Math.abs(state.target.x - stroke.restX) < REPOSITION)
    return true;
  state.stroke = null;
  return false;
}

function flipFace(state: PaddleState): void {
  // Take over from the face still visible during an automatic turn.
  commitFace(state, state.manual ? !state.forehand : state.turn < 0.5);
  state.manual = true;
  state.stroke = null;
}

export function stepPaddle(
  state: PaddleState,
  input: TickInput["paddle"] | undefined,
  player?: PlayerState,
  shoulder = 0,
  receiving = false,
): void {
  const { target, lean } = state;
  const from = state.pose.position;
  if (!input) {
    // Releasing capture must also cancel motion still in the filter.
    state.recentPush.fill(0);
    state.recentSweep.fill(0);
    target.x = from.x;
    target.z = from.z;
  }
  const right = 0.00125 * (input?.right ?? 0);
  const forward = 0.0011 * (input?.forward ?? 0);
  const travel = pushTravel(state.recentPush, forward);
  const sweep = sweepTravel(state, right, travel);
  // Clamp the target itself so reversing at a limit never pays back lost motion.
  // During a turn the hand stays in table axes. Only its available
  // reach moves with the shoulders, so turning alone cannot steer a drive.
  target.x = lateralReach(aim(from.x, target.x, sweep), shoulder);
  target.z = clamp(aim(from.z, target.z, -travel), -forwardReach(target.x, shoulder), -0.18);
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const speed = Math.min(0.65, MAX_STEP / Math.max(MAX_STEP, Math.hypot(dx, dz)));
  const x = from.x + follow(dx, speed);
  const z = from.z + follow(dz, speed);
  lean.lateral += follow(
    clamp((x - from.x) * SIMULATION_HZ / LEAN_SPEED, -1, 1) - lean.lateral,
    0.24,
  );
  lean.forward += follow(
    clamp((from.z - z) * SIMULATION_HZ / LEAN_SPEED, -1, 1) - lean.forward,
    0.24,
  );

  // Leave time to finish a turn before contact. A late reach keeps the
  // current face, and a manual switch still takes priority.
  if (input?.flip)
    flipFace(state);
  const reaching = Math.abs(x) > Math.abs(from.x) || forward < 0;
  if (!state.manual && !holdFace(state, right, forward, receiving) && reaching) {
    if (x > FOREHAND_AT)
      state.forehand = true;
    else if (x < BACKHAND_AT)
      state.forehand = false;
  }
  const direction = state.forehand ? 1 : -1;
  state.turnSpeed += (direction - state.turnSpeed) * 0.4;
  state.turn = clamp(state.turn + TURN_STEP * state.turnSpeed, 0, 1);
  if (state.turn === 0 || state.turn === 1)
    state.turnSpeed = 0;
  state.pose = pose(x, z, state.turn, lean, player);
  drive(
    state,
    (from.z - z) * SIMULATION_HZ,
    player ? Math.abs(player.position.z) - READY_DEPTH : 0,
  );
}
