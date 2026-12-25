import { readShot, type Bot } from "./bot";
import { planCentreHit, stepCourtFlight, type CourtContact } from "./bounce";
import { flightAt } from "./collision";
import { GRAVITY } from "./flight";
import { FEED_TOPSPIN, FEED_VELOCITY, MACHINE_OUTLET } from "./machine";
import { CONTACT_DEPTH } from "./reach";
import { cloneBall, type BallState } from "./state";
import { dot } from "./vector";
import { SIMULATION_HZ, TABLE, type Vector3 } from "./world";
import type { PaddlePose } from "./paddle";

const TICK = 1 / SIMULATION_HZ;
const TOSS_SECONDS = 0.4;
export const READY: PaddlePose = {
  position: { x: 0, y: 1.08, z: -1.51 },
  pitch: -0.11,
  yaw: 0,
  roll: -0.95,
};

export interface Intercept {
  ball: BallState;
  ticks: number;
}

export interface Counter {
  start: PaddlePose;
  contact: PaddlePose;
  speed: Vector3;
  at: number;
  duration: number;
  /** Optional lateral foot adjustment for shared court space. */
  clearance?: number;
}

// The practice toss is a vertical arc ending exactly at the machine outlet.
// The opening ball is repeatable regardless of the previous exchange.
export function tossBall(ball: BallState, age: number): void {
  const time = age * TICK;
  if (time < -TOSS_SECONDS)
    return;
  ball.position.y = MACHINE_OUTLET.y - 0.5 * GRAVITY * time * (time + TOSS_SECONDS);
  ball.velocity.y = -GRAVITY * (time + TOSS_SECONDS / 2);
}

function contactPose(position: Vector3, normal: Vector3): PaddlePose {
  const forehand = position.x < -0.24;
  // Lay the handle farther to the side when lifting a low return.
  const low = Math.max(0, (1 - position.y) / 0.085);
  return {
    position: {
      x: position.x - normal.x * CONTACT_DEPTH,
      y: position.y - normal.y * CONTACT_DEPTH,
      z: position.z - normal.z * CONTACT_DEPTH,
    },
    pitch: -Math.atan2(normal.y, normal.z),
    // On the partner's right, meet the ball with the opposite rubber.
    // Reversing the blade axis also brings the handle back towards the body.
    yaw: Math.asin(normal.x) + (forehand ? Math.PI : 0),
    roll: -0.97 - 0.34 * Math.max(Math.abs(position.x), low),
  };
}

function openingStroke(): Counter {
  const ball = {
    position: { ...MACHINE_OUTLET },
    velocity: { x: 0, y: 0, z: 0 },
    angularVelocity: { x: 0, y: 0, z: 0 },
  };
  tossBall(ball, 0);
  const hit = planCentreHit(ball, FEED_VELOCITY, FEED_TOPSPIN);
  if (!hit)
    throw new Error("Unreachable opening feed");
  return {
    start: READY,
    contact: contactPose(ball.position, hit.normal),
    speed: hit.speed,
    at: 0,
    duration: TOSS_SECONDS * SIMULATION_HZ + 10,
  };
}

const FEED = openingStroke();

function contactCost({ x, y, z }: Vector3, floor: number, depth: number): number {
  if (Math.abs(x) > 0.96 || z > -0.68 || y < floor || y > 1.45)
    return Infinity;
  return Math.abs(z + depth) + 2.8 * Math.abs(y - 1.02);
}

function awayBounce(hit: CourtContact): boolean {
  return (hit.kind === "table" || hit.kind === "edge") && hit.point.z < 0;
}

// Predict once, after the player strikes. Choose a comfortable contact just
// beyond the end line, reaching over the deck for short balls.
export function intercept(live: BallState, floor: number, depth = 1.4): Intercept | undefined {
  const ball = cloneBall(live);
  let bounced = false;
  let best: Intercept | undefined;
  let cost = Infinity;
  for (let ticks = 1; ticks <= SIMULATION_HZ * 1.6; ticks++) {
    const hit = stepCourtFlight(ball).find(
      (event) => event.kind !== "cord" && event.kind !== "net",
    );
    if (hit && (bounced || !awayBounce(hit)))
      break;
    bounced ||= !!hit;
    const { y, z } = ball.position;
    if (z < -Math.max(1.75, depth + 0.15) || y < TABLE.height)
      break;
    const score = bounced ? contactCost(ball.position, floor, depth) : Infinity;
    if (score < cost) {
      cost = score;
      best = { ticks, ball: flightAt(ball, "air", TICK / 2) };
    }
  }
  return best;
}

// Start with an easy rhythm. Alternate the opening side between runs,
// then mix wider cross-court balls with a slower return to the middle.
const OPENING = [0.025, -0.06, 0.09];
const PLACEMENT = [-0.19, 0.045, 0.23, 0.09, -0.27, -0.12, 0.15, 0.3, -0.04];

function placement(returns: number, run: number, x: number): number {
  const sign = run % 2 ? 1 : -1;
  const opening = OPENING[returns];
  if (opening !== undefined)
    return sign * opening;
  const index = (returns - OPENING.length + (run - 1) * 2) % PLACEMENT.length;
  const target = sign * (PLACEMENT[index] ?? 0);
  return target - 0.08 * x;
}

export function planCounter(
  live: BallState,
  start: PaddlePose,
  age: number,
  returns: number,
  run: number,
  bot?: Bot,
): Counter | undefined {
  if (live.velocity.z >= 0)
    return;
  const target = intercept(live, bot?.floor ?? 0.915);
  if (!target)
    return;
  return counterFor(target, start, age, returns, run, -live.velocity.z, bot);
}

// Solve a single swing against the actual incoming spin. Apply the rushed
// punch before checking the speed limit, including on a defensive block.
function solveCounter(
  ball: BallState,
  returns: number,
  lane: number,
  drive: number,
  punch: number,
): ReturnType<typeof planCentreHit> {
  const { x, y, z } = ball.position;
  const pace = returns < OPENING.length ? 0 : Math.min(0.16, Math.abs(lane) - 0.13);
  // Close the face on a drive and add topspin to keep the faster ball on the table.
  const forward = ((0.82 - z) * 2.35 + pace) * (1 + drive);
  const hit = planCentreHit(
    ball,
    {
      x: (lane - x) * forward / (1.38 - z),
      y: 2.22 + (1.04 - y) * 2.8 - drive * (1.85 - 0.48 * drive),
      z: forward,
    },
    180 + (z + 1.18) * 78 + 170 * drive,
  );
  if (!hit || hit.normal.z < 0.65)
    return;
  hit.speed.z += 0.5 * punch;
  if (dot(hit.speed, hit.speed) <= 8 ** 2)
    return hit;
}

// Keep the intended placement if possible. In doubles a failed attack
// can become a controlled drive or, as a last resort, a central block.
// All attempts share one read of the ball and one fatigue update.
function chooseCounter(
  ball: BallState,
  returns: number,
  lane: number,
  drive: number,
  punch: number,
  doubles: boolean,
): ReturnType<typeof planCentreHit> {
  const attack = solveCounter(ball, returns, lane, drive, punch);
  if (attack || !doubles)
    return attack;
  const controlled = drive > 0 ? solveCounter(ball, returns, lane, drive * 0.6, punch) : undefined;
  return controlled ?? solveCounter(ball, returns, 0, 0, punch);
}

// All bots plan in the far player's frame. Aim in table coordinates and
// express the swing relative to this actor's stance for the animation.
export function counterFor(
  target: Intercept,
  start: PaddlePose,
  age: number,
  returns: number,
  run: number,
  incoming: number,
  bot?: Bot,
  doubles?: { origin: number; lane: number; observedTicks: number },
): Counter | undefined {
  const { ball, ticks } = target;
  const { x } = ball.position;
  const relative = doubles ? { ...ball.position, x: x - doubles.origin } : ball.position;
  const response = bot &&
    readShot(bot, relative, incoming, age, ticks, run, returns, doubles?.observedTicks);
  const aim = response?.lane ?? placement(returns, run, x);
  const lane = doubles ? doubles.lane + aim * 0.34 : aim;
  const drive = response?.drive ?? 0;
  const punch = response?.punch ?? 0;
  const hit = chooseCounter(ball, returns, lane, drive, punch, !!doubles);
  if (!hit)
    return;
  const contact = contactPose(relative, hit.normal);
  if (response) {
    // A simpler shot still inherits the original timing and contact errors.
    contact.pitch -= 0.13 * response.punch;
    contact.position.x -= response.drift;
  }
  const delay = response?.delay ?? 0;
  const reaction = Math.max(0, (response?.reaction ?? 0) * SIMULATION_HZ - 10);
  const duration = bot
    ? Math.max(Math.min(32, ticks + 0.5), ticks + 0.5 + delay - reaction)
    : ticks + 0.5;
  return { start, contact, speed: hit.speed, at: age + ticks + 0.5 + delay, duration };
}

export function blend(a: PaddlePose, b: PaddlePose, t: number): PaddlePose {
  const u = Math.min(1, Math.max(0, t));
  const mix = (x: number, y: number) => x + (y - x) * u * u * (3 - 2 * u);
  return {
    position: {
      x: mix(a.position.x, b.position.x),
      y: mix(a.position.y, b.position.y),
      z: mix(a.position.z, b.position.z),
    },
    pitch: mix(a.pitch, b.pitch),
    yaw: mix(a.yaw, b.yaw),
    roll: mix(a.roll, b.roll),
  };
}

// The first ball leaves on a tick boundary. Counters meet it halfway
// through a tick. Stay linear across contact in both cases.
function strokeTravel(
  ticks: number,
  contact: PaddlePose,
  speed: Vector3,
  opening: boolean,
): number {
  const centre = opening ? TICK : TICK / 2;
  const time = Math.abs(ticks) * TICK;
  const space = contact.position.y - TABLE.height - 0.145;
  const length = ticks < 0 ? Math.max(0.012, Math.min(0.09, space)) : 0.11;
  const reach = length / Math.max(1, Math.sqrt(dot(speed, speed)));
  const ease = reach * (1 - Math.exp(-Math.max(0, time - centre) / reach));
  return Math.sign(ticks) * (Math.min(centre, time) + ease);
}

export function partnerPose(counter: Counter | undefined, age: number, ready = READY): PaddlePose {
  const { start, contact, speed, at, duration } = counter ?? FEED;
  const ticks = age - at;
  const travel = strokeTravel(ticks, contact, speed, !counter);
  const pose = {
    ...contact,
    position: {
      x: contact.position.x + speed.x * travel,
      y: contact.position.y + speed.y * travel,
      z: contact.position.z + speed.z * travel,
    },
  };
  if (ticks < -6) {
    const progress = Math.max(0, (ticks + duration - 10) / Math.max(1, duration - 16));
    const winding = Math.sin(progress * Math.PI) ** 2;
    const back = blend(start, pose, progress);
    back.position.x += winding * (counter ? 0.08 * Math.tanh(5 * contact.position.x) : -0.16);
    back.position.z -= winding * 0.14;
    back.roll -= winding * 0.24;
    return back;
  }
  if (ticks > 10)
    return blend(pose, ready, (ticks - 10) / 46);
  return pose;
}
