import { BALL, SIMULATION_HZ, TABLE } from "@table-tennis/game";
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
import { createNetMotion } from "./net-motion";
import { sampleFlight, type FlightPath } from "./trajectory";

export interface FlightPreview {
  launch(path: FlightPath, onTime: (time: number) => void): void;
  compare(path: FlightPath | undefined): void;
  seek(time: number): void;
  advance(delta: number): void;
  playing: boolean;
  rate: number;
}

// Hold the last frame for a moment so even a short drop is easy to follow.
const END_HOLD = 0.1;

function markedBall(): Mesh {
  const surface = finish(0xffffff);
  surface.map = paint(512, 256, (ctx) => {
    ctx.fillStyle = "#ff7315";
    ctx.fillRect(0, 0, 512, 256);
    // An asymmetric training mark makes the direction of rotation visible on replay.
    for (const x of [0, 128, 256, 384, 512]) {
      ctx.fillStyle = "#1a3450";
      ctx.beginPath();
      ctx.arc(x, 128, 23, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = "#fff9df";
      ctx.fillRect(x - 10, 52, 20, 42);
    }
  });
  surface.emissive.setHex(0xc0a590);
  surface.emissiveMap = surface.map;
  const ball = new Mesh(new SphereGeometry(BALL.radius, 36, 24), surface);
  const rim = new Mesh(ball.geometry, new MeshBasicMaterial({ color: 0xfff9df, side: BackSide }));
  rim.scale.setScalar(1.18);
  ball.add(rim);
  return ball;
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

function createGuide(parent: Object3D, reference: boolean): (path?: FlightPath) => void {
  const guide = new MeshBasicMaterial({ color: reference ? 0x4effe3 : 0xfff9df });
  const geometry = new SphereGeometry(reference ? 0.005 : 0.0065, 12, 8);
  const dots = new InstancedMesh(geometry, guide, SIMULATION_HZ);
  const ring = new Mesh(new RingGeometry(0.044, 0.055, 48), guide);
  ring.rotation.x = -Math.PI / 2;
  const matrix = new Matrix4();
  const point = new Vector3();
  parent.add(dots, ring);

  return (path) => {
    dots.visible = !!path;
    ring.visible = !!path?.landing;
    if (!path)
      return;
    dots.count = 0;
    for (let tick = 0; tick / SIMULATION_HZ < path.duration; tick += 2) {
      sampleFlight(path, tick / SIMULATION_HZ, point);
      dots.setMatrixAt(dots.count++, matrix.setPosition(point));
    }
    dots.instanceMatrix.needsUpdate = true;
    dots.computeBoundingSphere();
    if (path.landing) {
      const { x, z } = path.landing.point;
      ring.position.set(x, TABLE.height + (reference ? 0.0006 : 0.0008), z);
    }
  };
}

function pausedTime(path: FlightPath, next: FlightPath, elapsed: number): number {
  if (path.impact && Math.abs(elapsed - path.impact.time) < 1e-9)
    return next.impact?.time ?? next.duration;
  return elapsed >= path.duration - 1e-9 ? next.duration : Math.min(next.duration, elapsed);
}

export function createFlightPreview(parent: Object3D): FlightPreview {
  const moveNet = createNetMotion(parent);
  const ball = markedBall();
  const shadow = ballShadow();
  const guide = createGuide(parent, false);
  const compare = createGuide(parent, true);
  parent.add(ball, shadow);
  let path: FlightPath | undefined;
  let elapsed = 0;
  let report: (time: number) => void;

  function display(time: number): void {
    if (!path)
      return;
    elapsed = time;
    sampleFlight(path, time, ball.position, ball.quaternion);
    moveNet(path, Math.min(time, path.duration));
    const { x, y, z } = ball.position;
    shadow.visible = Math.abs(z) < TABLE.length / 2 && Math.abs(x) < TABLE.width / 2;
    shadow.position.set(x, TABLE.height + 0.0006, z);
    shadow.scale.setScalar(1 + (y - TABLE.height - BALL.radius) * 2);
    shadow.material.opacity = 0.76 / shadow.scale.x;
    report(Math.min(time, path.duration));
  }

  return {
    playing: true,
    rate: 0.25,
    launch(next, onTime) {
      const time = path && !this.playing ? pausedTime(path, next, elapsed) : 0;
      path = next;
      report = onTime;
      guide(next);
      display(time);
    },
    compare,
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
