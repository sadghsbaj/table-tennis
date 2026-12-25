import { planCentreHit, type CourtContact } from "./bounce";
import { flightAt } from "./collision";
import { stepFreeFlight } from "./flight";
import { blend, partnerPose, READY, type Counter } from "./partner";
import { CONTACT_DEPTH } from "./reach";
import { SIMULATION_HZ, TABLE } from "./world";
import type { TickInput } from "./input";
import type { PaddlePose } from "./paddle";
import type { BallState, PlayerState } from "./state";

export type ServeMode = "alternate" | "player" | "bot";
export type ServeResult = "Missed serve" | "Wrong half" | "Serve out" | "Serve into net" | "Let";

export interface Service {
  mode: ServeMode;
  turn: number;
  server: "player" | "bot";
  phase: "ready" | "toss" | "first" | "second" | "live";
  net: boolean;
  at: number;
  stroke?: Counter;
  forward: number;
  right: number;
}

export const BOT_TOSS = Object.freeze({ x: 0, y: 1.04, z: -TABLE.length / 2 - 0.15 });
export const TOSS_TICKS = 0.6 * SIMULATION_HZ - 0.5;
const PRESENT = Math.round(0.45 * SIMULATION_HZ);
const RELEASE_SPEED = 3.015;
const COMMIT = 12.5;

export function serverFor(mode: ServeMode, turn: number): Service["server"] {
  return mode === "alternate" ? turn % 4 < 2 ? "player" : "bot" : mode;
}

// Plan at a half tick on the descending leg. Integrate the same vertical
// toss as the live ball, then solve for the rubber velocity at contact.
function fallingBall(): BallState {
  const ball = {
    position: { x: 0, y: BOT_TOSS.y, z: 0 },
    velocity: { x: 0, y: RELEASE_SPEED, z: 0 },
    angularVelocity: { x: 0, y: 0, z: 0 },
  };
  for (let i = 0; i < Math.floor(TOSS_TICKS); i++)
    stepFreeFlight(ball);
  return flightAt(ball, "air", 0.5 / SIMULATION_HZ);
}

const falling = fallingBall();

function prepare(service: Service, ball: BallState, start: PaddlePose): Counter | undefined {
  const home = service.server === "player";
  const direction = home ? -1 : 1;
  const { x, z } = ball.position;
  const pace = Math.min(1.45, service.forward / 210);
  const brush = Math.tanh(service.right / 100);
  const depth = Math.abs(z) + BOT_TOSS.z;
  // A deeper toss needs more carry. The bot drives a little steeper so
  // a soft block can lift the opening ball back over the net.
  const speed = 4.65 + 2.45 * pace + 2.4 * depth;
  const velocity = {
    x: (0.76 * brush - x) * speed / (Math.abs(z) + 1.2),
    y: (home ? -2.72 : -3.08) + 1.15 * pace - 1.5 * depth,
    z: direction * speed,
  };
  const hit = planCentreHit(
    falling,
    velocity,
    direction * (90 + 28 * pace),
    direction * brush * 95,
  );
  if (!hit)
    return;
  const { normal } = hit;
  const flipped = home && Math.cos(start.yaw) < 0;
  const contact = {
    position: {
      x: x - normal.x * CONTACT_DEPTH,
      y: falling.position.y - normal.y * CONTACT_DEPTH,
      z: z - normal.z * CONTACT_DEPTH,
    },
    pitch: -Math.atan2(direction * normal.y, direction * normal.z),
    yaw: Math.asin(direction * normal.x) - (flipped ? Math.PI : 0),
    roll: home ? 0.85 : -0.97,
  };
  return { start, contact, speed: hit.speed, at: service.at, duration: home ? COMMIT : TOSS_TICKS };
}

// Same forward and sideways mouse travel as a local swipe.
const BOT_SERVES = [[125, 0], [148, -29], [64, 34], [172, 14], [112, -44], [82, 22]] as const;

export function createService(mode: ServeMode, turn: number, ball: BallState): Service {
  const server = serverFor(mode, turn);
  const service: Service = {
    mode,
    turn,
    server,
    phase: "ready",
    net: false,
    at: PRESENT + TOSS_TICKS,
    forward: 0,
    right: 0,
  };
  if (server === "bot") {
    Object.assign(ball.position, BOT_TOSS);
    const index = mode === "alternate" ? 2 * Math.floor(turn / 4) + turn % 2 : turn;
    const [forward, right] = BOT_SERVES[index % BOT_SERVES.length] ?? BOT_SERVES[0];
    service.forward = forward;
    service.right = right;
    service.stroke = prepare(service, ball, READY);
  } else {
    ball.position.z = -BOT_TOSS.z;
  }
  return service;
}

export function release(service: Service, ball: BallState, age: number): void {
  service.phase = "toss";
  service.at = age + TOSS_TICKS;
  ball.velocity.y = RELEASE_SPEED;
}

export function presentBall(ball: BallState, player: PlayerState): void {
  ball.position.x = player.position.x;
  ball.position.z = Math.max(-BOT_TOSS.z, Math.min(1.72, player.position.z - 0.35));
}

// Accumulate the forward gesture while the ball is in the air. Commit the
// last 100 ms to the swing so frame timing doesn't decide a good serve.
export function servingHand(
  service: Service,
  ball: BallState,
  age: number,
  player: PlayerState,
  blade: PaddlePose,
  input?: TickInput,
): PaddlePose {
  if (service.phase === "ready") {
    presentBall(ball, player);
    if (input?.primary.pressed)
      release(service, ball, age);
  }
  const ticks = age - service.at;
  if (service.phase === "toss" && input && ticks <= -COMMIT) {
    service.forward = Math.max(0, service.forward + input.paddle.forward);
    service.right += input.paddle.right;
  }
  if (service.stroke) {
    const next = age + 1;
    const pose = partnerPose(service.stroke, Math.max(next, service.at - 6), blade);
    const progress = (ticks + COMMIT) / (COMMIT - 1.5);
    return blend(service.stroke.start, pose, progress);
  }
  const load = service.phase === "ready" ? 0 : Math.sin(Math.PI * (1 + ticks / TOSS_TICKS));
  const wind = {
    ...blade,
    position: {
      x: ball.position.x + 0.16 + 0.05 * load + 0.07 * Math.tanh(service.right / 90),
      y: 1.02 + 0.08 * load,
      z: ball.position.z + 0.06 + 0.08 * load - 0.04 * Math.tanh(service.forward / 90),
    },
  };
  if (
    service.phase === "toss" &&
    ticks === -COMMIT &&
    service.forward >= 10 &&
    Math.hypot(player.position.x - ball.position.x, player.position.z - ball.position.z) < 0.83
  )
    service.stroke = prepare(service, ball, wind);
  return wind;
}

export function judgeServe(service: Service, hit: CourtContact): ServeResult | undefined {
  if (hit.kind === "paddle") {
    service.phase = "first";
    return;
  }
  if (hit.kind === "side" || hit.kind === "body")
    return "Serve out";
  if (hit.kind === "net" || hit.kind === "cord" || hit.kind === "post") {
    if (service.phase !== "second")
      return "Serve into net";
    service.net = true;
    return;
  }
  const serverSide = service.server === "player" ? hit.point.z > 0 : hit.point.z < 0;
  if (serverSide !== (service.phase === "first"))
    return service.net ? "Serve into net" : "Wrong half";
  if (service.phase === "first")
    service.phase = "second";
  else if (service.net)
    return "Let";
  else
    service.phase = "live";
}
