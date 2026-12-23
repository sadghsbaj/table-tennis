import {
  Bone,
  DirectionalLight,
  HemisphereLight,
  MeshBasicMaterial,
  ShadowMaterial,
  Vector3,
  type Group,
  type Mesh,
  type Scene,
} from "three";

import { cylinder, paint, panel } from "../court/model";

import { createPlayer } from "./player";
import { setStance, type Stance } from "./rig";
import { oval } from "./shape";

export interface Studio {
  pose(stance: Stance): void;
  skeleton(visible: boolean): void;
  focus(): Vector3;
}

function markers(root: Group): Mesh[] {
  const links = new MeshBasicMaterial({ color: 0x11e9eb, depthTest: false, transparent: true });
  const dots = new MeshBasicMaterial({ color: 0xff6138, depthTest: false, transparent: true });
  const parts: Mesh[] = [];
  const bones: Bone[] = [];
  root.traverse((node) => {
    if (node instanceof Bone)
      bones.push(node);
  });
  for (const bone of bones) {
    const dot = oval(bone, dots, [0, 0, 0], [0.016, 0.016, 0.016]);
    dot.renderOrder = 12;
    parts.push(dot);
    if (bone.parent instanceof Bone) {
      const offset = bone.position;
      const link = cylinder(bone.parent, links, 0.006, offset.length(), [0, 0, 0]);
      link.position.copy(offset).multiplyScalar(0.5);
      link.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), offset.clone().normalize());
      link.renderOrder = 11;
      parts.push(link);
    }
  }
  for (const part of parts) {
    part.visible = false;
    part.castShadow = false;
  }
  return parts;
}

function stage(scene: Scene): void {
  const map = paint(1024, 1024, (ctx) => {
    ctx.translate(512, 512);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 490);
    shade.addColorStop(0, "#6075895e");
    shade.addColorStop(1, "#70859800");
    ctx.fillStyle = shade;
    ctx.fillRect(-512, -512, 1024, 1024);
    ctx.strokeStyle = "#ffffffc9";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 385, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = "#7991a7ad";
    for (let i = 0; i < 72; i++) {
      ctx.fillRect(-1.5, 392, 3, i % 9 === 0 ? 23 : 8);
      ctx.rotate(Math.PI / 36);
    }
  });
  const base = new MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  panel(scene, base, 1.94, 1.94, [0, -0.003, 0]).rotation.x = -Math.PI / 2;
  const shadow = new ShadowMaterial({ color: 0x435e79, opacity: 0.27 });
  panel(scene, shadow, 6, 6, [0, -0.001, 0]).rotation.x = -Math.PI / 2;
}

export function lightStage(scene: Scene, sun: DirectionalLight): void {
  stage(scene);
  sun.position.set(-2.2, 5, 3.1);
  sun.intensity = 2.15;
  sun.shadow.radius = 6;
  const rim = new DirectionalLight(0xb9ecff, 2.6);
  rim.position.set(1, 2, -3);
  scene.add(rim, new HemisphereLight(0xfffaff, 0xffe0d9, 1.95));
}

export function createStudio(scene: Scene, sun: DirectionalLight): Studio {
  const rig = createPlayer();
  scene.add(rig.root);
  const parts = markers(rig.root);
  lightStage(scene, sun);
  return {
    pose: (stance) => setStance(rig, stance),
    skeleton(visible) {
      for (const part of parts)
        part.visible = visible;
    },
    focus: () => rig.head.getWorldPosition(new Vector3()),
  };
}
