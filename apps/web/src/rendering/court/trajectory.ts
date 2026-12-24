import {
  BALL,
  netContactFraction,
  SIMULATION_HZ,
  stepFreeFlight,
  TABLE,
  type BallState,
  type FlightModel,
} from "@table-tennis/game";
import { Vector3, type Quaternion } from "three";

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
  position: Vector3;
  angle: number;
}

export interface FlightPath {
  samples: Sample[];
  axis: Vector3;
  duration: number;
  end: Vector3;
  net: boolean;
}

// The camera, timeline and guides all read the same run of the shared simulation.
export function traceFlight(settings: Launch, model: FlightModel): FlightPath {
  const ball = launchBall(settings);
  const axis = new Vector3().copy(ball.angularVelocity);
  let speed = axis.length();
  axis.normalize();
  let previous = new Vector3().copy(ball.position);
  let angle = 0;
  const samples = [{ position: previous, angle }];
  for (let tick = 0; tick < SIMULATION_HZ; tick++) {
    stepFreeFlight(ball, model);
    const position = new Vector3().copy(ball.position);
    const { x, y, z } = ball.angularVelocity;
    const nextSpeed = Math.hypot(x, y, z);
    // Store unwrapped angles. At high spin a single tick can span more than half a turn.
    angle += (speed + nextSpeed) / (2 * SIMULATION_HZ);
    speed = nextSpeed;
    samples.push({ position, angle });
    const contact = netContactFraction(previous, position);
    if (contact !== undefined || position.y <= END_HEIGHT) {
      const fraction = contact ?? (previous.y - END_HEIGHT) / (previous.y - position.y);
      const end = previous.clone().lerp(position, fraction);
      const duration = (tick + fraction) / SIMULATION_HZ;
      return { samples, axis, duration, end, net: contact !== undefined };
    }
    previous = position;
  }
  throw new Error("Flight exceeds the one-second preview");
}

export function sampleFlight(
  path: FlightPath,
  time: number,
  target: Vector3,
  rotation?: Quaternion,
): void {
  const tick = Math.max(0, Math.min(time, path.duration)) * SIMULATION_HZ;
  const index = Math.min(Math.floor(tick), path.samples.length - 2);
  const from = path.samples.at(index);
  const to = path.samples.at(index + 1);
  if (!from || !to)
    throw new Error("Missing flight samples");
  target.lerpVectors(from.position, to.position, tick - index);
  rotation?.setFromAxisAngle(path.axis, from.angle + (to.angle - from.angle) * (tick - index));
}
