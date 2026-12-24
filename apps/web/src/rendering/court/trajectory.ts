import {
  BALL,
  netContactFraction,
  SIMULATION_HZ,
  stepFreeFlight,
  stepTableFlight,
  TABLE,
  type BallState,
  type FlightModel,
  type TableBounce,
} from "@table-tennis/game";
import { Quaternion, Vector3 } from "three";

export type Launch = {
    kind: "shot";
    speed: number;
    angle: number;
    topspin: number;
    sidespin: number;
  }
  | { kind: "drop"; height: number };

export const launchLimits = {
  speed: { min: 4, max: 5, step: 0.1 },
  angle: { min: 15, max: 26, step: 1 },
  height: { min: 0.1, max: 1, step: 0.05 },
  spin: { min: -50, max: 50, step: 5 },
} as const;

const END_HEIGHT = TABLE.height + BALL.radius;
const HEADING = Math.atan(0.25);
const TURN = 2 * Math.PI;

function launchBall(settings: Launch): BallState {
  if (settings.kind === "drop") {
    return {
      position: { x: 0, y: END_HEIGHT + settings.height, z: 0.55 },
      velocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    };
  }
  const elevation = settings.angle * Math.PI / 180;
  const horizontal = settings.speed * Math.cos(elevation);
  const sin = Math.sin(HEADING);
  const cos = Math.cos(HEADING);
  return {
    position: { x: 0.3, y: 1.1, z: 1.15 },
    velocity: {
      x: -horizontal * sin,
      y: settings.speed * Math.sin(elevation),
      z: -horizontal * cos,
    },
    // The sliders use turns/s relative to the shot. Positive means down and right.
    angularVelocity: {
      x: -settings.topspin * TURN * cos,
      y: -settings.sidespin * TURN,
      z: settings.topspin * TURN * sin,
    },
  };
}

interface Sample {
  time: number;
  position: Vector3;
  angle: number;
}

// Sample.time is relative to launch. TableBounce.time is relative to one tick.
interface Impact extends Sample {
  incoming: BallState;
  outgoing: BallState;
  rotation: Quaternion;
  axis: Vector3;
}

export interface FlightPath {
  samples: Sample[];
  axis: Vector3;
  duration: number;
  end: Vector3;
  net: boolean;
  impact: Impact | undefined;
}

// End the replay at the next descent to table height or 40 cm past the far end.
const RECEIVER_Z = -TABLE.length / 2 - 0.4;

function endFraction(from: Vector3, to: Vector3): number | undefined {
  const height = to.y <= END_HEIGHT ? (from.y - END_HEIGHT) / (from.y - to.y) : 1;
  const depth = to.z <= RECEIVER_Z ? (from.z - RECEIVER_Z) / (from.z - to.z) : 1;
  if (to.y <= END_HEIGHT || to.z <= RECEIVER_Z)
    return Math.min(height, depth);
}

function spinSpeed(ball: BallState): number {
  const w = ball.angularVelocity;
  return Math.hypot(w.x, w.y, w.z);
}

// The camera, timeline and guides all read the same run of the shared simulation.
export function traceFlight(
  settings: Launch,
  model: FlightModel,
  followBounce = false,
): FlightPath {
  const ball = launchBall(settings);
  const axis = new Vector3().copy(ball.angularVelocity).normalize();
  let speed = spinSpeed(ball);
  let previous: Sample = { time: 0, position: new Vector3().copy(ball.position), angle: 0 };
  const samples = [previous];

  function record(state: BallState, time: number): Sample {
    const nextSpeed = spinSpeed(state);
    // Keep angles unwrapped. A fast spin can exceed half a turn in one tick.
    const angle = previous.angle + (speed + nextSpeed) * (time - previous.time) / 2;
    const position = new Vector3().copy(state.position);
    previous = { time, position, angle };
    samples.push(previous);
    speed = nextSpeed;
    return previous;
  }

  function finish(from: Sample, fraction: number, impact?: Impact): FlightPath {
    const end = from.position.clone().lerp(previous.position, fraction);
    const duration = from.time + (previous.time - from.time) * fraction;
    const angle = from.angle + (previous.angle - from.angle) * fraction;
    samples[samples.length - 1] = { position: end, time: duration, angle };
    return { samples, axis, duration, end, impact, net: !impact };
  }

  function afterImpact(hit: TableBounce, tick: number): FlightPath {
    const impact: Impact = {
      ...previous,
      incoming: hit.incoming,
      outgoing: hit.outgoing,
      rotation: new Quaternion().setFromAxisAngle(axis, previous.angle),
      axis: new Vector3().copy(hit.outgoing.angularVelocity).normalize(),
    };
    if (!followBounce)
      return { samples, axis, duration: impact.time, end: impact.position, impact, net: false };

    // The shared step already simulated the fraction of this tick after contact.
    speed = spinSpeed(hit.outgoing);
    if (hit.time < 1 / SIMULATION_HZ)
      record(ball, (tick + 1) / SIMULATION_HZ);
    for (let i = tick + 1; i < 2 * SIMULATION_HZ; i++) {
      const from = previous;
      stepFreeFlight(ball, model);
      const next = record(ball, (i + 1) / SIMULATION_HZ);
      const fraction = endFraction(from.position, next.position);
      if (fraction !== undefined)
        return finish(from, fraction, impact);
    }
    throw new Error("Rebound exceeds the two-second preview");
  }

  for (let tick = 0; tick < SIMULATION_HZ; tick++) {
    const from = previous;
    const hit = stepTableFlight(ball, model);
    const next = hit
      ? record(hit.incoming, tick / SIMULATION_HZ + hit.time)
      : record(ball, (tick + 1) / SIMULATION_HZ);
    const net = netContactFraction(from.position, next.position);
    if (net !== undefined)
      return finish(from, net);
    if (hit)
      return afterImpact(hit, tick);
  }
  throw new Error("No contact in the first second of the preview");
}

export function sampleFlight(
  path: FlightPath,
  time: number,
  target: Vector3,
  rotation?: Quaternion,
): void {
  const seconds = Math.max(0, Math.min(time, path.duration));
  // The exact impact is an extra sample between two regular ticks.
  const index = Math.max(1, path.samples.findIndex((sample) => sample.time >= seconds));
  const from = path.samples.at(index - 1);
  const to = path.samples.at(index);
  if (!from || !to)
    throw new Error("Missing flight samples");
  const fraction = (seconds - from.time) / (to.time - from.time);
  target.lerpVectors(from.position, to.position, fraction);
  if (!rotation)
    return;
  const angle = from.angle + (to.angle - from.angle) * fraction;
  const impact = path.impact;
  if (impact && seconds > impact.time) {
    // The new axis is in world space. Keep the orientation reached at contact.
    rotation.setFromAxisAngle(impact.axis, angle - impact.angle).multiply(impact.rotation);
  } else {
    rotation.setFromAxisAngle(path.axis, angle);
  }
}
