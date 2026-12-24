import {
  BALL,
  missedTable,
  SIMULATION_HZ,
  stepCourtFlight,
  TABLE,
  type BallState,
  type CourtContact,
  type FlightModel,
  type Miss,
} from "@table-tennis/game";
import { Quaternion, Vector3 } from "three";

export type Launch = {
    kind: "shot";
    origin?: { x: number; z: number; heading: number };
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
const RECEIVER = -TABLE.length / 2 - 0.4;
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
  const { x, z, heading } = settings.origin ?? { x: 0.3, z: 1.15, heading: HEADING };
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  return {
    position: { x, y: 1.1, z },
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
  rotation: Quaternion;
  // Axis and unwrapped angle travelled since the preceding sample.
  axis: Vector3;
  turn: number;
}

type Impact = CourtContact
& {
  position: Vector3;
};

export interface FlightPath {
  samples: Sample[];
  axis: Vector3;
  duration: number;
  end: Vector3;
  net: boolean;
  contacts: Impact[];
  impact: Impact | undefined;
  landing: Impact | undefined;
  miss: Miss | undefined;
}

function speed(ball: BallState): number {
  const w = ball.angularVelocity;
  return Math.hypot(w.x, w.y, w.z);
}

// A contact can change the spin axis between two regular ticks. Save the exact
// orientation there and compose the next turn in world coordinates.
export function recordFlight(ball: BallState, start = 0): {
  samples: Sample[];
  contacts: Impact[];
  axis: Vector3;
  last: Sample;
  record(state: BallState, time: number): Sample;
  contact(hit: CourtContact, time: number): Impact;
} {
  let axis = new Vector3().copy(ball.angularVelocity).normalize();
  let spin = speed(ball);
  const samples: Sample[] = [];
  const contacts: Impact[] = [];
  let last: Sample;
  function record(state: BallState, time: number): Sample {
    const from = samples.at(-1);
    if (from && time <= from.time)
      return from;
    const next = speed(state);
    const turn = from ? (spin + next) * (time - from.time) / 2 : 0;
    const rotation = new Quaternion().setFromAxisAngle(axis, turn);
    if (from)
      rotation.multiply(from.rotation);
    const point = { time, position: new Vector3().copy(state.position), axis, rotation, turn };
    last = point;
    samples.push(point);
    spin = next;
    return point;
  }
  const initial = record(ball, start);
  return {
    samples,
    contacts,
    axis: initial.axis,
    get last() {
      return last;
    },
    record,
    contact(hit: CourtContact, time: number): Impact {
      const sample = record(hit.incoming, time);
      axis = new Vector3().copy(hit.outgoing.angularVelocity).normalize();
      spin = speed(hit.outgoing);
      const event = { ...hit, time, position: sample.position };
      contacts.push(event);
      return event;
    },
  };
}

function isLanding(hit: CourtContact): boolean {
  return hit.kind === "table" || hit.kind === "edge";
}

function isNet(hit: CourtContact): boolean {
  return hit.kind === "net" || hit.kind === "cord" || hit.kind === "post";
}

// After a legal bounce, follow the return to table height or 40 cm past the far end.
function replayEnd(from: Sample, to: Sample): void {
  const a = from.position;
  const b = to.position;

  const height = b.y <= END_HEIGHT && a.y > END_HEIGHT ? (a.y - END_HEIGHT) / (a.y - b.y) : 1;
  const depth = b.z <= RECEIVER && a.z > RECEIVER ? (a.z - RECEIVER) / (a.z - b.z) : 1;
  const fraction = Math.min(height, depth);
  to.position.lerpVectors(a, b, fraction);
  to.time = from.time + fraction * (to.time - from.time);
  to.turn *= fraction;
  to.rotation.setFromAxisAngle(to.axis, to.turn).multiply(from.rotation);
}

export function traceFlight(
  settings: Launch,
  model: FlightModel,
  followBounce = false,
): FlightPath {
  const ball = launchBall(settings);
  const track = recordFlight(ball);
  const { contacts } = track;
  let landing: Impact | undefined;
  let miss: Miss | undefined;

  function finish(): FlightPath {
    return {
      samples: track.samples,
      axis: track.axis,
      duration: track.last.time,
      end: track.last.position,
      net: contacts.some(isNet),
      contacts,
      impact: contacts.at(0),
      landing,
      miss,
    };
  }

  function recordHits(hits: CourtContact[], start: number): boolean {
    for (const hit of hits) {
      const event = track.contact(hit, start + hit.time);
      if (isLanding(hit)) {
        if (landing)
          return true;
        landing = event;
      }
      if (!followBounce)
        return true;
    }
    return false;
  }

  for (let tick = 0; tick < SIMULATION_HZ * 2; tick++) {
    if (recordHits(stepCourtFlight(ball, model), tick / SIMULATION_HZ))
      return finish();
    const last = track.last;
    const next = track.record(ball, (tick + 1) / SIMULATION_HZ);
    if (landing && reachedEnd(last, next)) {
      replayEnd(last, next);
      return finish();
    }
    if (!landing)
      miss ??= missedTable(next.position);
    if (next.position.y < TABLE.height - 0.2)
      return finish();
  }
  return finish();
}

function reachedEnd(from: Sample, to: Sample): boolean {
  return to.position.z <= RECEIVER || from.position.y > END_HEIGHT && to.position.y <= END_HEIGHT;
}

export function sampleFlight(
  path: Pick<FlightPath, "samples">,
  time: number,
  target: Vector3,
  rotation?: Quaternion,
): void {
  const seconds = Math.max(path.samples.at(0)?.time ?? 0, time);
  const last = path.samples.at(-1);
  if (last && seconds >= last.time) {
    target.copy(last.position);
    rotation?.copy(last.rotation);
    return;
  }
  const index = Math.max(1, path.samples.findIndex((sample) => sample.time >= seconds));
  const from = path.samples.at(index - 1);
  const to = path.samples.at(index);
  if (!from || !to)
    throw new Error("Missing flight samples");
  const fraction = (seconds - from.time) / (to.time - from.time);
  target.lerpVectors(from.position, to.position, fraction);
  rotation?.setFromAxisAngle(to.axis, to.turn * fraction).multiply(from.rotation);
}
