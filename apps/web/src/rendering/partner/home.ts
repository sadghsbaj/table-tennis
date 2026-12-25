import {
  AnimationMixer,
  Group,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type AnimationClip,
  type BufferAttribute,
  type Object3D,
  type PerspectiveCamera,
} from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";

import { paddleModel } from "../court/paddle";

import { gripFrame, joint, rotate } from "./limb";
import { createSleeve } from "./sleeve";

const WRIST_LIMIT = 0.44; // radians between the hand and the forearm

type DrawGrip = (x: number, z: number, camera: PerspectiveCamera) => void;

function triangles(index: BufferAttribute, keep: (i: number) => boolean): number[] {
  const selected: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    if (keep(a) && keep(b) && keep(c))
      selected.push(a, b, c);
  }
  return selected;
}

// Keep only triangles bound to the playing arm. Never alter the partner's
// shared index buffer or the poses used to calculate body contacts.
function isolateArm(model: Object3D): void {
  const arm = joint(model, "hand_r");
  const forearm = joint(model, "lowerarm_r");
  const joints = new Set<Object3D>();
  arm.traverse((part) => joints.add(part));
  model.traverse((part) => {
    if (!(part instanceof SkinnedMesh))
      return;
    part.visible = false;
    const mesh = part.geometry;
    const bones = mesh.getAttribute("skinIndex");
    const index = mesh.index;
    if (part.name !== "Player" || !index) {
      if (part.name.startsWith("Sweatband") && part.skeleton.bones[bones.getX(0)] === forearm)
        part.visible = true;
      return;
    }
    const pos = mesh.getAttribute("position");
    const boneIndex = part.skeleton.bones.findIndex((bone) => bone === forearm);
    const local = part.skeleton.boneInverses[boneIndex]?.clone().multiply(part.bindMatrix);
    const vertex = new Vector3();
    // End the skin under the wristband, 16 cm from the elbow in bind space.
    const onArm = (i: number): boolean => {
      const bone = part.skeleton.bones[bones.getX(i)];
      if (bone === forearm && local)
        return vertex.fromBufferAttribute(pos, i).applyMatrix4(local).y > 0.16;
      return !!bone && joints.has(bone);
    };
    part.geometry = mesh.clone().setIndex(triangles(index, onArm));
    part.visible = true;
  });
}

function createGrip(
  scene: Object3D,
  model: Object3D,
  clips: AnimationClip[],
  blade: Object3D,
): DrawGrip {
  const ready = clips.find((clip) => clip.name === "17 Ready");
  if (!ready)
    throw new Error("Missing ready stance");
  const mixer = new AnimationMixer(model);
  mixer.clipAction(ready).play();
  mixer.update(0);
  isolateArm(model);

  const elbow = joint(model, "lowerarm_r");
  const hand = joint(model, "hand_r");
  const { offset, inverse } = gripFrame(joint(model, "Paddle"));
  // The home paddle and the partner show opposite rubbers. Swap sides
  // around the handle without changing the blade or its simulated pose.
  const neutral = new Quaternion();
  const halfTurn = new Quaternion(0, 1, 0, 0);
  const wrist = new Quaternion();
  const goal = new Vector3();
  const direction = new Vector3();
  const sleeve = createSleeve(scene);
  const cuff = new Vector3();
  const finger = new Vector3();
  const swing = new Quaternion();
  return (x, z, camera) => {
    wrist.copy(blade.quaternion).multiply(halfTurn).multiply(inverse);
    goal.copy(offset).applyQuaternion(wrist).negate().add(blade.position);
    finger.set(0, 1, 0).applyQuaternion(wrist);
    direction.set(goal.x - x - 0.18, goal.y - 0.31, goal.z - z - 0.03).normalize();
    const angle = finger.angleTo(direction);
    swing.setFromUnitVectors(finger, direction);
    if (angle > WRIST_LIMIT)
      swing.slerp(neutral, 1 - WRIST_LIMIT / angle);
    direction.copy(finger).applyQuaternion(swing);
    swing.multiply(wrist);
    rotate(elbow, swing);
    rotate(hand, wrist);
    model.position.set(0, 0, 0);
    model.position.subVectors(goal, hand.getWorldPosition(cuff));
    elbow.localToWorld(cuff.set(-0.0055, 0.184, -0.002));
    sleeve(cuff, direction, camera);
  };
}

export interface HomeView {
  blade: Group;
  arm: Group;
  attach(source: Object3D, clips: AnimationClip[]): void;
  draw: DrawGrip;
}

export function createHome(scene: Object3D): HomeView {
  const blade = paddleModel(false);
  const arm = new Group();
  scene.add(arm);
  let pose: DrawGrip | undefined;
  return {
    blade,
    arm,
    attach(source, clips) {
      const model = clone(source);
      pose = createGrip(arm, model, clips, blade);
      arm.add(model);
    },
    draw(x, z, camera) {
      if (arm.visible)
        pose?.(x, z, camera);
    },
  };
}
