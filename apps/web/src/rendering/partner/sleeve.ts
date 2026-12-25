import { TABLE } from "@table-tennis/game";
import {
  BufferGeometry,
  CubicBezierCurve3,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Mesh,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from "three";

import { finish } from "../court/model";

const SIDES = 24;
// Millimetres at successive cross sections, starting inside the cuff.
const RADII = [36, 43, 47, 52, 59, 61, 60, 56, 49, 48, 51, 55, 62, 67, 69, 70, 70, 70];
const circle = Array.from(
  { length: SIDES },
  (_, i) => {
    const theta = 2 * Math.PI * i / SIDES;
    return { x: Math.cos(theta), y: Math.sin(theta), i };
  },
);
const N = RADII.length - 1;

export function createSleeve(parent: Object3D): (
  start: Vector3,
  direction: Vector3,
  camera: PerspectiveCamera,
) => void {
  const shape = new BufferGeometry();
  const points = new Float32BufferAttribute(new Float32Array(SIDES * RADII.length * 3), 3);
  points.setUsage(DynamicDrawUsage);
  shape.setAttribute("position", points);
  const triangles: number[] = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < SIDES; i++) {
      const a = j * SIDES + i;
      const b = j * SIDES + (i + 1) % SIDES;
      triangles.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  }
  shape.setIndex(triangles);
  const fabric = finish(0x273b57, 0.9);
  const sleeve = new Mesh(shape, fabric);
  sleeve.frustumCulled = false;
  parent.add(sleeve);
  const curve = new CubicBezierCurve3();
  const tangent = new Vector3();
  const centre = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const vertex = new Vector3();
  const lastDirection = new Vector3();
  const lastEye = new Vector3();
  return (start, direction, camera) => {
    if (
      curve.v0.equals(start) && lastDirection.equals(direction) && lastEye.equals(camera.position)
    )
      return;
    lastDirection.copy(direction);
    lastEye.copy(camera.position);
    // Follow the wrist, round the elbow and end behind the camera.
    curve.v0.copy(start);
    curve.v1.copy(start).addScaledVector(direction, -0.27);
    curve.v2.copy(curve.v1);
    curve.v2.x -= direction.x * 0.095;
    curve.v2.z += 0.62;
    curve.v2.y -= 0.11;
    // Keep an extended arm above the deck until it clears the end line.
    const lift = Math.min(1, Math.max(0, (TABLE.length / 2 + 0.27 - start.z) / 0.27));
    const level = TABLE.height + 0.075;
    curve.v1.y += lift * Math.max(0, level - curve.v1.y);
    curve.v2.y += lift * Math.max(0, level - curve.v2.y);
    curve.v3.copy(camera.position);
    curve.v3.x = curve.v2.x * 0.8 + (camera.position.x + 0.22) * 0.2;
    curve.v3.y -= 0.62;
    curve.v3.z += 0.49;
    right.set(1, 0, 0);
    for (const [j, mm] of RADII.entries()) {
      const t = j / N;
      const radius = mm / 1000;
      curve.getPoint(t, centre);
      curve.getTangent(t, tangent);
      up.crossVectors(tangent, right).normalize();
      right.crossVectors(up, tangent).normalize();
      for (const { x, y, i } of circle) {
        vertex.copy(centre).addScaledVector(right, x * radius).addScaledVector(up, y * radius);
        points.setXYZ(j * SIDES + i, vertex.x, vertex.y, vertex.z);
      }
    }
    points.needsUpdate = true;
    shape.computeVertexNormals();
  };
}
