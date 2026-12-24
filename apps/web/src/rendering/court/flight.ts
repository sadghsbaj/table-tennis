import { BALL, SIMULATION_HZ, stepFreeFlight, TABLE, type BallState } from "@table-tennis/game";
import {
  BackSide,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  Vector3,
  type Object3D,
} from "three";

import { finish, paint } from "./model";

export type Launch = { kind: "shot"; speed: number; angle: number }
  | { kind: "drop"; height: number };

// Keep shots above the net and over the table until we simulate contacts.
export const launchLimits = {
  speed: { min: 4, max: 5, step: 0.1 },
  angle: { min: 15, max: 26, step: 1 },
  height: { min: 0.1, max: 1, step: 0.05 },
} as const;

export interface FlightPreview {
  launch(settings: Launch, onTime: (time: number) => void): number;
  seek(time: number): void;
  advance(delta: number): void;
  playing: boolean;
  rate: number;
}

const END_HEIGHT = TABLE.height + BALL.radius;
const MAX_TICKS = SIMULATION_HZ;
// Hold the last frame for a moment so even a short drop is easy to follow.
const END_HOLD = 0.1;

function launchBall(settings: Launch): BallState {
  if (settings.kind === "drop") {
    return {
      position: { x: 0, y: END_HEIGHT + settings.height, z: 0.55 },
      velocity: { x: 0, y: 0, z: 0 },
    };
  }
  const elevation = settings.angle * Math.PI / 180;
  const horizontal = settings.speed * Math.cos(elevation);
  const heading = Math.atan(0.25);
  return {
    position: { x: 0.3, y: 1.1, z: 1.15 },
    velocity: {
      x: -horizontal * Math.sin(heading),
      y: settings.speed * Math.sin(elevation),
      z: -horizontal * Math.cos(heading),
    },
  };
}

interface FlightPath {
  points: Vector3[];
  duration: number;
}

// Cache one short run so seeking, the guide and the moving ball use identical ticks.
export function traceFlight(settings: Launch): FlightPath {
  const ball = launchBall(settings);
  const points = [new Vector3().copy(ball.position)];
  for (let tick = 0; tick < MAX_TICKS; tick++) {
    const height = ball.position.y;
    stepFreeFlight(ball);
    points.push(new Vector3().copy(ball.position));
    if (ball.position.y <= END_HEIGHT) {
      // Stop playback partway through the final segment. There is no bounce yet.
      const fraction = (height - END_HEIGHT) / (height - ball.position.y);
      return { points, duration: (tick + fraction) / SIMULATION_HZ };
    }
  }
  throw new Error("Flight exceeds the one-second preview");
}

export function sampleFlight(path: FlightPath, time: number, target: Vector3): void {
  const tick = Math.max(0, Math.min(time, path.duration)) * SIMULATION_HZ;
  const index = Math.min(Math.floor(tick), path.points.length - 2);
  const from = path.points.at(index);
  const to = path.points.at(index + 1);
  if (!from || !to)
    throw new Error("Missing flight samples");
  target.lerpVectors(from, to, tick - index);
}

function ballShadow(): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const map = paint(64, 64, (ctx) => {
    const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "#00142b");
    fade.addColorStop(1, "#00142b00");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 64);
  });
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const shadow = new Mesh(new PlaneGeometry(0.085, 0.085), material);
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

export function createFlightPreview(parent: Object3D): FlightPreview {
  const ball = new Mesh(new SphereGeometry(BALL.radius, 36, 24), finish(0xff7315));
  ball.material.emissive.setHex(0xc03c00);
  const rim = new Mesh(ball.geometry, new MeshBasicMaterial({ color: 0xfff9df, side: BackSide }));
  rim.scale.setScalar(1.18);
  ball.add(rim);
  const shadow = ballShadow();
  const guide = new MeshBasicMaterial({ color: 0xfff9df });
  const dots = new InstancedMesh(new SphereGeometry(0.0065, 12, 8), guide, MAX_TICKS);
  const ring = new Mesh(new RingGeometry(0.045, 0.052, 48), guide);
  ring.rotation.x = -Math.PI / 2;
  parent.add(ball, shadow, dots, ring);
  let path: FlightPath | undefined;
  let elapsed = 0;
  let report: (time: number) => void;

  function display(time: number): void {
    if (!path)
      return;
    elapsed = time;
    sampleFlight(path, time, ball.position);
    const { x, y, z } = ball.position;
    shadow.position.set(x, TABLE.height + 0.0006, z);
    shadow.scale.setScalar(1 + (y - END_HEIGHT) * 2);
    shadow.material.opacity = 0.76 / shadow.scale.x;
    report(Math.min(time, path.duration));
  }

  return {
    playing: true,
    rate: 0.25,
    launch(settings, onTime) {
      path = traceFlight(settings);
      report = onTime;
      const matrix = new Matrix4();
      dots.count = 0;
      for (const [tick, point] of path.points.entries()) {
        if (tick % 2 === 0 && tick < path.points.length - 1)
          dots.setMatrixAt(dots.count++, matrix.setPosition(point));
      }
      dots.instanceMatrix.needsUpdate = true;
      dots.computeBoundingSphere();
      sampleFlight(path, path.duration, ring.position);
      ring.position.y = TABLE.height + 0.0008;
      display(0);
      return path.duration;
    },
    seek(time) {
      if (path)
        display(Math.max(0, Math.min(time, path.duration)));
    },
    advance(delta) {
      if (!path || !this.playing)
        return;
      display((elapsed + delta * this.rate) % (path.duration + END_HOLD));
    },
  };
}
