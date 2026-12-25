import { stepCourtFlight } from "./bounce";
import { FOOTWORK } from "./footwork";
import { LEAN_SPEED } from "./paddle";
import { CONTACT_DEPTH } from "./reach";
import { cloneBall, READY_DEPTH, type BallState, type PlayerState } from "./state";
import { SIMULATION_HZ, TABLE, type Vector3 } from "./world";
import type { TickInput } from "./input";
import type { SeatId } from "./paddle-contact";
import type { RallyHand } from "./rally";

export interface Seat {
  readonly id: SeatId;
  player: PlayerState;
  hand: RallyHand;
}

interface Chance extends Vector3 {
  at: number;
}

type Role = "ready" | "yield" | "cover" | "take" | "recover";

export interface Teammate {
  side: 1 | -1;
  role: Role;
  seen: number;
  reconsider: number;
  recovery: number;
  flight: Chance[];
  target?: Chance;
  committed: boolean;
}

export function createTeammate(side: 1 | -1): Teammate {
  return { side, role: "ready", seen: 0, reconsider: 0, recovery: 0, flight: [], committed: false };
}

const HZ = SIMULATION_HZ;
const REACTION = Math.round(0.135 * HZ);
const SET = Math.round(0.105 * HZ);
const RECOVER = Math.round(0.18 * HZ);
const STANCE = TABLE.width / 4;

function clamp(value: number, limit: number): number {
  return Math.min(limit, Math.max(-limit, value));
}

function inRange({ y, z }: Vector3): boolean {
  return z > 1.03 && y > 0.88 && y < 1.29;
}

// Read the shot once, using the same spin, drag and rebound as the live ball.
// The controller never sees the machine's pattern or the next launch.
function forecast(live: BallState, bounced: boolean): Chance[] {
  const ball = cloneBall(live);
  const flight: Chance[] = [];
  for (let tick = 1; tick <= HZ * 1.3; tick++) {
    for (const hit of stepCourtFlight(ball)) {
      const landed = hit.kind === "table" || hit.kind === "edge";
      if (!landed || bounced || hit.point.z <= 0)
        return flight;
      bounced = true;
    }
    const { x, y, z } = ball.position;
    if (z > 1.98 || ball.velocity.z <= 0 || y < TABLE.height - 0.1)
      break;
    if (bounced && inRange(ball.position))
      flight.push({ x, y, z, at: tick + REACTION });
  }
  return flight;
}

// Time needed to get the blade in front of this sample. Credit a short
// step already in motion, then budget for braking and a compact block.
function travel(seat: Seat, sample: Chance): number {
  const { player, hand } = seat;
  const blade = hand.blade.position;
  const lateral = Math.abs(sample.x - blade.x - player.velocity.x * 0.065);
  const depth = Math.abs(sample.z + CONTACT_DEPTH - blade.z - player.velocity.z * 0.06);
  const sideStep = Math.max(0, lateral - 0.16) / FOOTWORK.sideSpeed;
  const depthStep = Math.max(0, depth - 0.12) / FOOTWORK.depthSpeed;
  const reset = hand.paddle.turnSpeed ? 0.09 : hand.extension * 0.4;
  return Math.hypot(sideStep, depthStep) + reset + 0.035;
}

function intercept(bot: Teammate, seat: Seat, depth: number): Chance | undefined {
  let best: Chance | undefined;
  let cost = Infinity;
  for (const sample of bot.flight) {
    const spare = (sample.at - bot.seen - bot.recovery) / HZ - travel(seat, sample);
    if (spare < -0.035)
      continue;
    const score = Math.abs(depth - sample.z) +
      1.5 * Math.abs(1.075 - sample.y) +
      Math.max(0, 0.09 - spare);
    if (score < cost) {
      cost = score;
      best = sample;
    }
  }
  return best;
}

// A pair of bots makes the same decision from the same observation.
// Earliest reachable sample wins, then travel time, then the stable seat.
function botLead(flight: Chance[], self: Seat, other: Seat): boolean {
  for (const sample of flight) {
    const ours = travel(self, sample);
    const theirs = travel(other, sample);
    if (Math.min(ours, theirs) <= (sample.at - REACTION) / HZ)
      return ours === theirs ? self.id < other.id : ours < theirs;
  }
  return false;
}

// Use the unassisted blade. The game's own reach correction is not a
// signal that a human has decided to take the shot.
function linedUp(bot: Teammate, other: Seat): boolean {
  const { player, hand } = other;
  const blade = hand.blade.position;
  const depth = blade.z - CONTACT_DEPTH;
  const x = blade.x - hand.paddle.assist.x;
  const speed = player.velocity.x + hand.paddle.lean.lateral * LEAN_SPEED;
  const margin = bot.role === "yield" ? 0.18 : 0.155;
  for (const sample of bot.flight) {
    if (sample.at < bot.seen || Math.abs(sample.z - depth) > 0.06)
      continue;
    const time = (sample.at - bot.seen) / HZ;
    const lead = clamp(speed * Math.min(0.24, time), 0.43);
    const gap = sample.x - x;
    // Running clear of the lane is a release, even if a blade is still crossing.
    if (gap * lead < -0.008 && Math.abs(lead) > 0.12 && Math.abs(gap) > 0.04)
      return false;
    return Math.abs(gap) < margin || gap * lead > 0 && Math.abs(gap) < Math.abs(lead) + margin;
  }
  return false;
}

function leaveRoom(bot: Teammate): void {
  bot.role = "yield";
  bot.target = undefined;
}

function choose(bot: Teammate, self: Seat, other: Seat): void {
  const front = intercept(bot, self, 1.49);
  if (!front)
    return;
  if (other.player.controller === "bot") {
    if (!botLead(bot.flight, self, other))
      return leaveRoom(bot);
    bot.role = "take";
    bot.target = front;
    return;
  }
  shareLane(bot, self, other, front);
}

function shareLane(bot: Teammate, self: Seat, other: Seat, front: Chance): void {
  const theirs = linedUp(bot, other);
  const blade = other.hand.blade.position;
  // Mirror the priority zone when the pair swaps wings. On the human
  // side, back up a marginal reach instead of taking it in front of them.
  const across = front.x * bot.side;
  const seam = across > -0.28 && across < 0.2;
  const behind = blade.z + 0.19;
  // Leave the entire lane to a deep player or a partner on the far wing.
  // Across the seam a staggered second contact is still possible.
  if (seam && bot.role === "yield" && behind > 1.9 && Math.abs(blade.x - front.x) < 0.21)
    return;
  if (theirs && (!seam || across < -0.06 || behind > 1.9))
    return leaveRoom(bot);
  const backup = seam && (theirs || bot.role === "cover" || Math.abs(blade.x - front.x) < 0.5);
  const late = backup ? intercept(bot, self, Math.max(1.73, behind)) : undefined;
  if (theirs && (!late || late.z < blade.z + 0.09))
    return leaveRoom(bot);
  bot.role = late ? "cover" : "take";
  bot.target = late ?? front;
}

function read(bot: Teammate, self: Seat, other: Seat, ball: BallState, bounced: boolean): void {
  bot.seen++;
  if (bot.seen === REACTION)
    bot.flight = forecast(ball, bounced);
  if (bot.committed || !bot.flight.length)
    return;
  // Watch the partner at 30 Hz. Freeze the final approach and follow-through.
  const finalRead = bot.target && bot.target.at - bot.seen <= SET;
  if (bot.seen >= bot.reconsider || finalRead && other.player.controller === "player") {
    const previous = bot.role;
    choose(bot, self, other);
    // Let a new decision settle through a brief wrist correction.
    bot.reconsider = other.player.controller === "bot"
      ? 2 * HZ
      : bot.seen + (previous === bot.role ? 4 : 10);
  }
  if (bot.target && bot.target.at - bot.seen <= SET)
    bot.committed = true;
}

function reset(bot: Teammate): void {
  if (bot.committed)
    bot.recovery = RECOVER;
  bot.committed = false;
  bot.seen = 0;
  bot.reconsider = 0;
  bot.target = undefined;
  bot.flight.length = 0;
  bot.role = bot.recovery ? "recover" : "ready";
}

function steer(bot: Teammate, self: Seat, other: Seat): TickInput {
  const { player, hand } = self;
  const target = bot.target;
  const ticks = target ? target.at - bot.seen : Infinity;
  const open = bot.side * STANCE + clamp(other.player.position.x + bot.side * STANCE, 0.15) * 0.6;
  const clear = bot.role === "yield" && bot.side * other.player.position.x > -0.1
    ? bot.side * 0.13
    : 0;
  const shade = bot.role === "cover" ? bot.side * 0.115 : 0;
  const x = target ? target.x + shade : open + clear;
  const z = target ? target.z + 0.41 : READY_DEPTH + 0.17;
  const dx = x - player.position.x;
  const dz = z - player.position.z;
  const pace = target ? 1 : 0.73;
  const settle = 1 - bot.recovery / RECOVER;
  const reach = target ? target.x - player.position.x - player.velocity.x * 0.075 : 0;
  const arm = clamp(reach, 0.09);
  const wind = ticks > SET && ticks < SET * 2.5 ? 0.032 : 0;
  const { target: aim } = hand.paddle;
  return {
    movement: {
      right: clamp(dx * 7, pace) * settle,
      forward: clamp(-dz * 10, pace) * settle,
    },
    paddle: {
      right: clamp((arm - aim.x) * 105, 8),
      forward: clamp((aim.z + 0.33 - wind) * 150, 6),
    },
    primary: { held: false, pressed: false, released: false },
  };
}

export function teammateInput(
  bot: Teammate,
  self: Seat,
  other: Seat,
  ball: BallState | undefined,
  bounced: boolean,
): TickInput {
  if (bot.recovery > 0)
    bot.recovery--;
  // Cross behind between shots. Switching sides during a live ball
  // would put the yielding paddle right across the human's return.
  if (!ball && Math.abs(other.player.position.x) > 0.135)
    bot.side = other.player.position.x > 0 ? -1 : 1;
  if (ball && ball.velocity.z > 0 && ball.position.z < 2)
    read(bot, self, other, ball, bounced);
  else
    reset(bot);
  return steer(bot, self, other);
}
