import { SIMULATION_HZ, TABLE } from "./world";
import type { TickInput } from "./input";
import type { PlayerState } from "./state";

// Metres from the centre line and the net, measured between the player's feet.
export const FOOTWORK = Object.freeze({
  halfWidth: 0.95,
  near: TABLE.length / 2 + 0.10,
  far: TABLE.length / 2 + 0.95,
  sideSpeed: 1.8,
  depthSpeed: 1.05,
});

const DT = 1 / SIMULATION_HZ;
// Exponential response, with time constants in seconds.
const START = 1 - Math.exp(-DT / 0.04);
const STOP = 1 - Math.exp(-DT / 0.024);
const REVERSE = 1 - Math.exp(-DT / 0.018);
const APPROACH = 0.06;
const TURN = 1 - Math.exp(-DT / 0.105);
const TURN_ANGLE = Math.PI / 15;

// Movement follows the table axes. Only an explicit turn changes stance.
function faceCourt(player: PlayerState, side: number, turn: number): void {
  player.stance = Math.max(-1, Math.min(1, player.stance + turn));
  const facing = (side === 1 ? 0 : Math.PI) - player.stance * TURN_ANGLE;
  const delta = facing - player.yaw;
  player.yaw += Math.abs(delta) < 0.00001 ? delta : TURN * delta;
}

function moveAxis(
  player: PlayerState,
  axis: "x" | "z",
  target: number,
  low: number,
  high: number,
): void {
  const from = player.position[axis];
  const speed = player.velocity[axis];
  // Ease into a boundary over the final few centimetres. Braking is faster
  // than the initial push so that a quick tap stays a small correction.
  const goal = Math.max((low - from) / APPROACH, Math.min(target, (high - from) / APPROACH));
  const rate = speed * goal < 0 ? REVERSE : Math.abs(goal) < Math.abs(speed) ? STOP : START;
  const next = Math.abs(goal - speed) < 0.005 ? goal : speed + (goal - speed) * rate;
  const position = from + next * DT;
  if (position <= low + 0.0001 && next < 0 || position >= high - 0.0001 && next > 0) {
    player.position[axis] = next < 0 ? low : high;
    player.velocity[axis] = 0;
    return;
  }
  player.position[axis] = position;
  player.velocity[axis] = next;
}

// Input is relative to the facing player. Keep stored velocity in world
// coordinates so a replay can resume in the middle of a step.
export function stepFootwork(
  player: PlayerState,
  input: TickInput["movement"] | undefined,
  turn = 0,
): void {
  if (!input) {
    player.velocity.x = 0;
    player.velocity.z = 0;
    return;
  }
  const side = player.position.z > 0 ? 1 : -1;
  const scale = side / Math.max(1, Math.hypot(input.right, input.forward));
  const { halfWidth, near, far, sideSpeed, depthSpeed } = FOOTWORK;
  moveAxis(player, "x", input.right * scale * sideSpeed, -halfWidth, halfWidth);
  moveAxis(
    player,
    "z",
    -input.forward * scale * depthSpeed,
    side > 0 ? near : -far,
    side > 0 ? far : -near,
  );
  faceCourt(player, side, turn);
}
