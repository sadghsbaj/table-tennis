import {
  AnimationMixer,
  MathUtils,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type AnimationClip,
  type BufferAttribute,
  type Group,
  type Object3D,
  type PerspectiveCamera,
} from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";

import { paddleModel } from "../court/paddle";

import { gripFrame, joint, rotate } from "./limb";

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
  const arm = joint(model, "upperarm_r");
  const joints = new Set<Object3D>();
  arm.traverse((part) => joints.add(part));
  model.traverse((part) => {
    if (!(part instanceof SkinnedMesh))
      return;
    const mesh = part.geometry;
    const index = mesh.index;
    const bones = mesh.getAttribute("skinIndex");
    const onArm = (i: number): boolean => {
      const bone = part.skeleton.bones[bones.getX(i)];
      return !!bone && joints.has(bone);
    };
    part.visible = false;
    if (!index)
      return;
    if (part.name !== "Player") {
      part.visible = part.name.startsWith("Sweatband") && onArm(0);
      if (part.visible)
        widenCuff(part);
      return;
    }
    part.geometry = mesh.clone().setIndex(triangles(index, onArm));
    part.visible = true;
  });
}

// Allow the wrist to turn inside the cuff without exposing the skin
// through the outer edge. Work in forearm coordinates on a private copy.
function widenCuff(part: SkinnedMesh): void {
  const mesh = part.geometry.clone();
  const bone = mesh.getAttribute("skinIndex").getX(0);
  const inverse = part.skeleton.boneInverses[bone];
  if (!inverse)
    return;
  const local = inverse.clone().multiply(part.bindMatrix);
  mesh.applyMatrix4(local);
  mesh.scale(1.09, 1, 1.09);
  mesh.applyMatrix4(local.invert());
  part.geometry = mesh;
}

function createGrip(model: Object3D, clips: AnimationClip[], blade: Object3D): DrawGrip {
  const ready = clips.find((clip) => clip.name === "17 Ready");
  if (!ready)
    throw new Error("Missing ready stance");
  const mixer = new AnimationMixer(model);
  mixer.clipAction(ready).play();
  mixer.update(0);
  isolateArm(model);
  const arm = joint(model, "upperarm_r");
  const elbow = joint(model, "lowerarm_r");
  const hand = joint(model, "hand_r");
  const { offset, inverse } = gripFrame(joint(model, "Paddle"));
  const wrist = new Quaternion();
  const goal = new Vector3();
  const direction = new Vector3();
  const shoulder = new Vector3();
  const finger = new Vector3();
  const swing = new Quaternion();
  // Extend the off-screen end beyond the near plane. Compensate at the
  // elbow so the forearm, wrist, fingers and paddle retain their size.
  arm.scale.y = 9;
  elbow.scale.y = 1 / arm.scale.y;

  return (x, z, camera) => {
    wrist.copy(blade.quaternion).multiply(inverse);
    goal.copy(offset).applyQuaternion(wrist).negate().add(blade.position);
    // The wrist follows the real handle. Let the elbow drop as the hand
    // comes off the table, and tuck it in for the forehand.
    const forehand = (1 - Math.cos(blade.rotation.y)) * 0.5;
    const turn = MathUtils.smoothstep(goal.z, 1.10, 1.62);
    direction
      .set(
        goal.x - x - 0.35 + 0.25 * forehand,
        goal.y - 0.63 + turn * 0.36,
        goal.z - z - 0.64 + turn * 0.22,
      )
      .normalize();
    // A tall viewport sees more of the arm. Bring the elbow back towards
    // the eye so the upper arm end stays outside the frame at full reach.
    const portrait = 1 - MathUtils.smoothstep(camera.aspect, 0.6, 1.3);
    shoulder.copy(camera.position);
    shoulder.y -= 0.38;
    shoulder.x += 0.51;
    shoulder.z += 0.1;
    direction.lerp(shoulder.subVectors(goal, shoulder).normalize(), portrait).normalize();
    finger.set(0, 1, 0).applyQuaternion(wrist);
    swing.setFromUnitVectors(finger, direction).multiply(wrist);
    rotate(arm, swing);
    elbow.quaternion.identity();
    rotate(hand, wrist);
    model.position.set(0, 0, 0);
    model.position.subVectors(goal, hand.getWorldPosition(direction));
  };
}

export interface HomeView {
  blade: Group;
  attach(source: Object3D, clips: AnimationClip[]): void;
  draw: DrawGrip;
}

export function createHome(scene: Object3D): HomeView {
  const blade = paddleModel(false);
  let pose: DrawGrip | undefined;
  return {
    blade,
    attach(source, clips) {
      const model = clone(source);
      pose = createGrip(model, clips, blade);
      scene.add(model);
    },
    draw(x, z, camera) {
      pose?.(x, z, camera);
    },
  };
}
