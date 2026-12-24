import { firstEntry, flightAt, type Collision } from "./collision";
import { GRAVITY, type FlightModel } from "./flight";
import { dot, subtract } from "./vector";
import { BALL, SIMULATION_HZ, type Vector3 } from "./world";
import type { BallState } from "./state";

interface Segment {
  a: Vector3;
  b: Vector3;
}

/** Endpoints of a rounded body part at both boundaries of one physics tick. */
export interface BodySweep {
  part: "head" | "torso" | "arm" | "hand" | "leg" | "foot";
  radius: number;
  from: Segment;
  to: Segment;
}

export interface BodyCollision extends Omit<Collision, "kind"> {
  kind: "body";
  part: BodySweep["part"];
  surfaceVelocity: Vector3;
}

function advance(p: Vector3, v: Vector3, time: number): Vector3 {
  return { x: p.x + v.x * time, y: p.y + v.y * time, z: p.z + v.z * time };
}

function velocity(from: Vector3, to: Vector3): Vector3 {
  const d = subtract(to, from);
  return { x: d.x * SIMULATION_HZ, y: d.y * SIMULATION_HZ, z: d.z * SIMULATION_HZ };
}

function proximity(body: BodySweep, speeds: Segment, time: number, ball: BallState): {
  distance: number;
  approach: number;
  surfaceVelocity: Vector3;
  gap: Vector3;
  centre: Vector3;
} {
  const a = advance(body.from.a, speeds.a, time);
  const b = advance(body.from.b, speeds.b, time);
  const axis = subtract(b, a);
  const length = dot(axis, axis);
  const along = length > 0 ? dot(subtract(ball.position, a), axis) / length : 0;
  const u = Math.max(0, Math.min(1, along));
  const centre = advance(a, axis, u);
  const gap = subtract(ball.position, centre);
  const distance = Math.sqrt(dot(gap, gap)) - body.radius;
  // A swinging forearm moves faster near the wrist than near the elbow.
  const surfaceVelocity = advance(speeds.a, subtract(speeds.b, speeds.a), u);
  const approach = dot(gap, subtract(ball.velocity, surfaceVelocity));
  return { distance, approach, surfaceVelocity, gap, centre };
}

function sweep(
  body: BodySweep,
  ball: BallState,
  model: FlightModel,
  elapsed: number,
  seconds: number,
): BodyCollision | undefined {
  const { from, to } = body;
  const speeds = { a: velocity(from.a, to.a), b: velocity(from.b, to.b) };
  const speed = Math.sqrt(dot(ball.velocity, ball.velocity)) + GRAVITY * seconds;
  const travel = (speed + Math.sqrt(Math.max(dot(speeds.a, speeds.a), dot(speeds.b, speeds.b)))) *
    seconds;
  const start = proximity(body, speeds, elapsed, ball);
  if (start.distance > BALL.radius + travel)
    return;
  const at = (t: number) =>
    t === 0 ? start : proximity(body, speeds, elapsed + t, flightAt(ball, model, t));
  const time = firstEntry(
    at,
    seconds,
    Math.max(1, Math.ceil(travel / (body.radius + BALL.radius))),
  );
  if (time === undefined)
    return;
  const { gap, centre, surfaceVelocity, approach, distance } = at(time);
  if (approach >= -1e-12)
    return;
  const length = distance + body.radius;
  const normal = { x: gap.x / length, y: gap.y / length, z: gap.z / length };
  const point = advance(centre, normal, body.radius);
  const incoming = flightAt(ball, model, time);
  incoming.position = advance(point, normal, BALL.radius);
  return { kind: "body", part: body.part, time, point, normal, surfaceVelocity, incoming };
}

export function bodyCollision(
  ball: BallState,
  body: readonly BodySweep[],
  model: FlightModel,
  elapsed: number,
  seconds: number,
): BodyCollision | undefined {
  let first: BodyCollision | undefined;
  for (const part of body) {
    const hit = sweep(part, ball, model, elapsed, first?.time ?? seconds);
    if (hit && (!first || hit.time < first.time))
      first = hit;
  }
  return first;
}
