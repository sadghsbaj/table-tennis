import { BOT_TOSS, MACHINE_OUTLET, TABLE, type Training } from "@table-tennis/game";
import { Euler, MathUtils, Quaternion, Vector3, type AnimationClip, type Object3D } from "three";

import type { Gaze } from "../court/practice";

import { Expression } from "./expression";
import { joint, Limb, rotate } from "./limb";
import { createMotion, LEAD, READY_X, READY_Z, TRAIL, type Motion } from "./motion";
import type { RemoteMotion } from "./remote";

const { smoothstep } = MathUtils;
const FEED_STEP = new Vector3(-0.041, 0, 0.21);
const SERVE_STEP = FEED_STEP.clone();
SERVE_STEP.z += BOT_TOSS.z - MACHINE_OUTLET.z;
const HIP_TURN = new Vector3(1, 0, 0);
const BACKHAND = new Vector3(-0.12, -0.106, 0.114);

interface Target {
  position: Vector3;
  rotation: Quaternion;
}

// Preserve the recorded ankle pivot. Shuffle the leading foot first,
// then reverse the order on the way back to the middle.
function footTarget(leg: Limb, side: number, motion: Motion, anchor?: Vector3): Target {
  const { stroke, feed } = motion;
  const position = leg.end.getWorldPosition(new Vector3());
  const rotation = leg.end.getWorldQuaternion(new Quaternion());
  if (anchor) {
    position.add(anchor);
    position.z = Math.min(-TABLE.length / 2 - 0.17, position.z - READY_Z + 0.03);
    return { position, rotation };
  }
  const dx = stroke?.dx ?? FEED_STEP.x;
  const dz = stroke?.dz ?? (motion.serving ? SERVE_STEP.z : FEED_STEP.z);
  const lead = (Math.abs(dx) > Math.abs(dz) ? dx : -dz) * side > 0;
  const { start, end } = lead ? LEAD : TRAIL;
  const out = smoothstep(stroke?.approach ?? feed, start, end);
  const back = smoothstep(stroke?.recovery ?? 0, 1 - end, 1 - start);
  const step = out - back;
  const height = Math.min(0.038, 0.18 * Math.hypot(dx, dz));
  position.x += dx * step;
  position.z = Math.min(-TABLE.length / 2 - 0.17, position.z + dz * step);
  position.y += height * Math.sin(Math.PI * step) ** 2;
  return { position, rotation };
}

// The study was animated in open space. At a real table keep the hips
// behind the apron and hinge forward without pitching the face or wrists.
function hinge(model: Object3D, hips: Object3D, preserve: Object3D[]): void {
  const position = hips.getWorldPosition(new Vector3());
  const tuck = position.z + TABLE.length / 2 + 0.36;
  if (tuck <= 0)
    return;
  const turn = new Quaternion().setFromAxisAngle(HIP_TURN, Math.min(0.53, tuck * 2.75));
  model.position.z -= tuck;
  model.position.y += smoothstep(tuck, 0, 0.14) * (0.836 - position.y);
  const rotations = preserve.map(
    (part) => ({ part, orientation: part.getWorldQuaternion(new Quaternion()) }),
  );
  rotate(hips, hips.getWorldQuaternion(new Quaternion()).premultiply(turn));
  for (const { part, orientation } of rotations)
    rotate(part, orientation);
}

function balance(model: Object3D, hips: Object3D, preserve: Object3D[], motion: Motion): void {
  const { stroke, lean, feed } = motion;
  model.position
    .addScaledVector(motion.serving ? SERVE_STEP : FEED_STEP, feed)
    .addScaledVector(BACKHAND, lean);
  if (!stroke)
    return;
  const { dx, dz, load, low } = stroke;
  // Load the outside leg on a drive. The push clip already steps forward.
  if (stroke.forehand) {
    const weight = (1 - stroke.short) * load;
    model.position.x += weight * 0.04;
    model.position.y -= weight * 0.08;
    model.position.z += weight * 0.08;
  }
  model.position.x += load * dx;
  model.position.z += load * dz;
  // Flex the knees as the player changes support on a wide step.
  const dip = 0.055 * Math.min(1, Math.abs(dx) / 0.6) * Math.sin(Math.PI * load);
  model.position.y -= load * low + dip;
  hinge(model, hips, preserve);
}

// For a cross-body grip reserve part of the arm span for depth. Moving
// directly towards a distant wrist can put the chest through the rubber.
// Keep the hand fixed and let the shoulder carry the remaining reach.
function placeShoulder(arm: Limb, goal: Vector3, remote: boolean): void {
  const offset = goal.clone().sub(arm.top.getWorldPosition(new Vector3()));
  const reach = arm.length - 0.008;
  if (!remote) {
    const extra = offset.length() - reach;
    if (extra > 0)
      arm.model.position.addScaledVector(offset.normalize(), extra);
    return;
  }
  const line = offset.clone().clampLength(0, reach);
  const clearance = 0.26 * smoothstep(line.x, 0.09, 0.28);
  if (line.z < clearance) {
    line.z = 0;
    line.clampLength(0, Math.sqrt(reach ** 2 - clearance ** 2));
    line.z = clearance;
  }
  arm.model.position.add(offset.sub(line));
}

function bindGrip(arm: Limb, grip: Object3D): (
  blade: Object3D,
  motion: Motion,
  remote: boolean,
) => void {
  const inverse = grip.quaternion.clone().normalize().invert();
  // The Blender paddle origin sits 47 mm below the centre of its rubber.
  const offset = new Vector3(0, 0.047, 0).applyQuaternion(grip.quaternion).add(grip.position);
  return (blade, motion, remote) => {
    const { stroke } = motion;
    const contact = remote ? 1 : motion.contact;
    const lift = remote ? 0 : motion.lift;
    const wrist = arm.end.getWorldQuaternion(new Quaternion());
    const goal = arm.end.getWorldPosition(new Vector3());
    // During contact the live blade drives the wrist. The rest of the
    // swing follows the clip with exactly the same shakehand grip.
    if (contact > 0 || lift > 0) {
      // During a fast change of sides the simulation rotates the blade
      // through half a turn. Aim for its final face to avoid reversing the wrist.
      const face = stroke?.face;
      const rotation = (face
        ? new Quaternion().setFromEuler(new Euler(face.pitch, face.yaw, face.roll))
        : blade.quaternion.clone()).multiply(inverse);
      const target = blade.position.clone().sub(offset.clone().applyQuaternion(rotation));
      goal.lerp(target, contact);
      wrist.slerp(rotation, contact);
      // Keep the follow-through above the deck as a deep lunge unwinds.
      const centre = offset.clone().applyQuaternion(wrist).add(goal);
      const clearance = smoothstep(centre.z, -1.53, -1.30) * lift;
      goal.y += clearance * Math.max(0, TABLE.height + 0.21 - centre.y);
      placeShoulder(arm, goal, remote);
      arm.solve(goal, wrist.clone());
    }
    blade.quaternion.copy(wrist).multiply(grip.quaternion).normalize();
    blade.position.copy(offset).applyQuaternion(wrist).add(goal);
  };
}

function present(free: Limb, palm: Object3D, motion: Motion, remote?: RemoteMotion): void {
  if (!motion.hold)
    return;
  const ball = remote?.toss ?? (motion.serving ? BOT_TOSS : MACHINE_OUTLET);
  const shift = new Vector3().copy(ball).sub(palm.getWorldPosition(new Vector3()));
  shift.y -= 0.051;
  const hand = free.end.getWorldPosition(new Vector3()).addScaledVector(shift, motion.hold);
  free.solve(hand, free.end.getWorldQuaternion(new Quaternion()));
}

// The mixer skips unchanged keys. Restore the authored rotations before
// sampling so repeated frames and restarts never accumulate IK offsets.
function authoredPose(parts: Object3D[], limbs: Limb[]): { save(): void; restore(): void } {
  for (const limb of limbs)
    parts.push(limb.top, limb.middle, limb.end);
  const saved = parts.map((bone) => ({ bone, local: bone.quaternion.clone() }));
  return {
    save() {
      for (const { bone, local } of saved)
        local.copy(bone.quaternion);
    },
    restore() {
      for (const { bone, local } of saved)
        bone.quaternion.copy(local);
    },
  };
}

// Pass null when sampling collision capsules. Only the presentation pass
// adds breathing, point gestures and gaze to the authored swing.
export type PoseActor = (
  blade: Object3D,
  training: Training | RemoteMotion,
  age: number,
  gaze?: Gaze | null,
) => void;

export function createActor(model: Object3D, clips: AnimationClip[]): PoseActor {
  const expression = new Expression(model);
  const sample = createMotion(model, clips);
  const arm = new Limb(model, ["upperarm_r", "lowerarm_r", "hand_r"]);
  const free = new Limb(model, ["upperarm_l", "lowerarm_l", "hand_l"]);
  const right = new Limb(model, ["thigh_r", "calf_r", "foot_r"]);
  const left = new Limb(model, ["thigh_l", "calf_l", "foot_l"]);
  const hips = joint(model, "pelvis");
  const head = joint(model, "Head");
  const preserve = [head, arm.top, free.top];
  const swing = bindGrip(arm, joint(model, "Paddle"));
  const palm = joint(model, "middle_01_l");
  const pose = authoredPose([...expression.bones, hips], [arm, free, right, left]);

  return (blade, training, age, gaze) => {
    pose.restore();
    const motion = sample(training, age);
    pose.save();

    model.position.set(READY_X, 0, READY_Z);
    const remote = "game" in training ? training : undefined;
    const first = footTarget(right, -1, motion, remote?.shuffle.feet[0]);
    const second = footTarget(left, 1, motion, remote?.shuffle.feet[1]);
    if (remote) {
      model.position.set(READY_X + remote.root.x, -0.05 * remote.swing, remote.root.z + 0.03);
      hinge(model, hips, preserve);
      model.position.z -= remote.setback;
    } else
      balance(model, hips, preserve, motion);
    if (gaze !== null)
      expression.apply("game" in training ? training.game : training, age, motion, free, gaze);
    swing(blade, motion, !!remote);
    present(free, palm, motion, remote);
    right.solve(first.position, first.rotation);
    left.solve(second.position, second.rotation);
  };
}
