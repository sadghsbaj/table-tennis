import { BALL, BLADE, TABLE } from "@table-tennis/game";
import {
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SphereGeometry,
  type Object3D,
  type Vector3,
} from "three";

interface DepthGuide {
  setVisible(value: boolean): void;
  paddle(position: Vector3): void;
  ball(position: Vector3, returned: boolean): void;
}

const LEVEL = TABLE.height + 0.002;
const SPACING = 0.032;
const MAX_DOTS = 24;

// Project both objects onto the same plane, even beyond the end line
// where the real shadows disappear. Only sample the current rendered poses.
export function createDepthGuide(parent: Object3D): DepthGuide {
  const layer = new Group();
  const guide = new Group();
  parent.add(layer);
  layer.add(guide);
  const cream = new MeshBasicMaterial({ color: 0xffe6a2, transparent: true, depthWrite: false });
  const mint = new MeshBasicMaterial({ color: 0x76ffe2, transparent: true, depthWrite: false });
  const ring = new Mesh(new RingGeometry(0.035, 0.042, 48), cream);
  ring.rotation.x = -Math.PI / 2;
  // Keep the projection readable even as it crosses behind the rubber.
  ring.material.depthTest = false;
  ring.renderOrder = 1;
  const trail = new MeshBasicMaterial({
    color: 0xffae53,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const dots = new InstancedMesh(new SphereGeometry(0.005, 8, 6), trail, MAX_DOTS);
  dots.frustumCulled = false;
  const matrix = new Matrix4();
  const blade = new Group();
  for (const angle of [0, Math.PI]) {
    const arc = new Mesh(
      new RingGeometry(BLADE.radius - 0.009, BLADE.radius, 20, 1, angle - 0.7, 1.4),
      mint,
    );
    arc.rotation.x = -Math.PI / 2;
    blade.add(arc);
  }
  guide.add(ring, dots, blade);
  return {
    setVisible(value: boolean): void {
      layer.visible = value;
    },
    paddle({ x, z }: Vector3): void {
      blade.position.set(x, LEVEL, z);
    },
    ball({ x, y, z }: Vector3, returned: boolean): void {
      guide.visible = !returned && z > 0 && y > LEVEL;
      if (!guide.visible)
        return;
      const fade = MathUtils.smoothstep(z, 0, 0.25);
      cream.opacity = fade * 0.91;
      mint.opacity = fade * 0.86;
      trail.opacity = fade * 0.85;
      ring.position.set(x, LEVEL, z);
      dots.count = Math.min(MAX_DOTS, Math.max(0, Math.floor((y - LEVEL - BALL.radius) / SPACING)));
      for (let i = 0; i < dots.count; i++)
        dots.setMatrixAt(i, matrix.makeTranslation(x, LEVEL + (i + 1) * SPACING, z));
      dots.instanceMatrix.needsUpdate = true;
    },
  };
}
