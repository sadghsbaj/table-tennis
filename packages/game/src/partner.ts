import { planCentreHit, stepCourtFlight, type CourtContact } from "./bounce";
import { flightAt } from "./collision";
import { MACHINE_OUTLET } from "./machine";
import { CONTACT_DEPTH } from "./reach";
import { dot } from "./vector";
import { SIMULATION_HZ, TABLE, type Vector3 } from "./world";
import type { PaddlePose } from "./paddle";
import type { BallState } from "./state";

const TICK = 1 / SIMULATION_HZ;
const READY: PaddlePose = {
  position: { x: 0, y: 1.08, z: -1.51 },
  pitch: -0.11,
  yaw: 0,
  roll: -0.95,
};

interface Intercept {
  ball: BallState;
  ticks: number;
}

export interface Counter {
  start: PaddlePose;
  contact: PaddlePose;
  speed: Vector3;
  at: number;
  duration: number;
}

function contactCost({ x, y, z }: Vector3): number {
  if (Math.abs(x) > 0.96 || z > -0.68 || y < 0.915 || y > 1.45)
    return Infinity;
  return Math.abs(z + 1.4) + 2.8 * Math.abs(y - 1.02);
}

function awayBounce(hit: CourtContact): boolean {
  return (hit.kind === "table" || hit.kind === "edge") && hit.point.z < 0;
}

// Predict once, after the player strikes. Choose a comfortable contact just
// beyond the end line, reaching over the deck for short balls.
function intercept(live: BallState): Intercept | undefined {
  const ball = flightAt(live, "air", 0);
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
    if (z < -1.75 || y < TABLE.height)
      break;
    const score = bounced ? contactCost(ball.position) : Infinity;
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
): Counter | undefined {
  if (live.velocity.z >= 0)
    return;
  const target = intercept(live);
  if (!target)
    return;
  const { ball, ticks } = target;
  const { x, y, z } = ball.position;
  const lane = placement(returns, run, x);
  const pace = returns < OPENING.length ? 0 : Math.min(0.16, Math.abs(lane) - 0.13);
  // Match the opening feed at the home end from different contact depths.
  const forward = (0.82 - z) * 2.35 + pace;
  const hit = planCentreHit(
    ball,
    {
      x: (lane - x) * forward / (1.38 - z),
      y: 2.22 + (1.04 - y) * 2.8,
      z: forward,
    },
    180 + (z + 1.18) * 78,
  );
  if (!hit || hit.normal.z < 0.65 || dot(hit.speed, hit.speed) > 8 ** 2)
    return;
  const { normal, speed } = hit;
  const contact = {
    position: {
      x: x - normal.x * CONTACT_DEPTH,
      y: y - normal.y * CONTACT_DEPTH,
      z: z - normal.z * CONTACT_DEPTH,
    },
    pitch: -Math.atan2(normal.y, normal.z),
    yaw: Math.asin(normal.x),
    roll: -1.03,
  };
  return { start, contact, speed, at: age + ticks + 0.5, duration: ticks + 0.5 };
}

function blend(a: PaddlePose, b: PaddlePose, t: number): PaddlePose {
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

// Ease through the backswing and finish. Keep the centre tick linear so
// the visible movement gives the collision solver the planned velocity.
export function partnerPose(counter: Counter | undefined, age: number): PaddlePose {
  if (!counter) {
    // Brush forward through the opening feed, then settle behind the end line.
    const serve = {
      ...READY,
      pitch: 0,
      position: { ...MACHINE_OUTLET, z: MACHINE_OUTLET.z - CONTACT_DEPTH },
    };
    if (age <= 0)
      return blend(READY, serve, (age + 24) / 24);
    return blend(serve, READY, age / 36);
  }
  const { start, contact, speed, at, duration } = counter;
  const ticks = age - at;
  const time = (Math.abs(ticks) - 0.5) * TICK;
  const reach = 0.09 / Math.max(1, Math.sqrt(dot(speed, speed)));
  const travel = Math.sign(ticks) * (TICK / 2 + reach * (1 - Math.exp(-time / reach)));
  const pose = {
    ...contact,
    position: {
      x: contact.position.x + speed.x * travel,
      y: contact.position.y + speed.y * travel,
      z: contact.position.z + speed.z * travel,
    },
  };
  if (ticks < -6)
    return blend(start, pose, (ticks + duration - 10) / (duration - 16));
  if (ticks > 10)
    return blend(pose, READY, (ticks - 10) / 46);
  return pose;
}
