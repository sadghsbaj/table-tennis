import {
  BOT_TOSS,
  MACHINE_OUTLET,
  SIMULATION_HZ,
  type Duel,
  type Training,
} from "@table-tennis/game";
import { Euler, MathUtils, Quaternion, Vector3, type Object3D } from "three";

import type { Gaze } from "../court/practice";

import { joint, rotate, type Limb } from "./limb";
import type { Motion } from "./motion";

const { smoothstep, clamp } = MathUtils;
type Target = Training["ball"]["position"];

function turn(bone: Object3D, pitch: number, yaw = 0, roll = 0): void {
  const change = new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, "YXZ"));
  rotate(bone, bone.getWorldQuaternion(new Quaternion()).premultiply(change));
}

// Clamp depth at close range. The ball can pass beside an ear or drop
// behind the player after a miss without flipping the direction of gaze.
function aim(origin: Vector3, target: Target, near: number): { yaw: number; pitch: number } {
  const dx = target.x - origin.x;
  const dz = Math.max(near, target.z - origin.z);
  return {
    yaw: Math.atan2(dx, dz),
    pitch: Math.atan2(origin.y - target.y, Math.hypot(dx, dz)),
  };
}

function watch(head: Object3D, neck: Object3D, target: Target, weight: number): void {
  const face = head.getWorldDirection(new Vector3());
  const origin = head.localToWorld(new Vector3(0, 0.095, 0.07));
  const { pitch, yaw } = aim(origin, target, 0.72);
  const nod = clamp(pitch + Math.asin(clamp(face.y, -1, 1)), -0.32, 0.39) * 0.78 * weight;
  const turnTo = clamp(yaw - Math.atan2(face.x, face.z), -0.68, 0.68) * 0.83 * weight;
  turn(neck, nod * 0.32, turnTo * 0.32);
  turn(head, nod * 0.68, turnTo * 0.68);
}

function focus(eye: Object3D, target: Target, weight: number): void {
  // The rig looks down local +Y at the eyes and +Z at the head.
  const forward = new Vector3(0, 1, 0).applyQuaternion(eye.getWorldQuaternion(new Quaternion()));
  const { yaw, pitch } = aim(eye.getWorldPosition(new Vector3()), target, 0.44);
  const vertical = clamp(pitch + Math.asin(clamp(forward.y, -1, 1)), -0.16, 0.24);
  const lateral = clamp(yaw - Math.atan2(forward.x, forward.z), -0.29, 0.29);
  turn(eye, vertical * weight, lateral * weight);
}

function gesture(training: Training | Duel, age: number): {
  win: number;
  loss: number;
  look: number;
} {
  const { decision, match } = training;
  if (!decision)
    return { win: 0, loss: 0, look: 1 };
  const time = (age - decision.at) / SIMULATION_HZ;
  const look = 1 - smoothstep(time, 0.02, match ? 0.34 : 0.19);
  const duration = match?.winner ? 2.15 : (training.restartAt - decision.at) / SIMULATION_HZ;
  const t = time / duration;
  const rise = smoothstep(t, 0.09, 0.34);
  const release = 1 - smoothstep(t, 0.53, 0.89);
  // A missed toss warrants less celebration than a long contested point.
  const effort = smoothstep(training.returns, 0, 4);
  const strength = match?.winner ? 1.22 : match ? 0.67 + 0.4 * effort : 0.42;
  const weight = rise * release * strength;
  return {
    look,
    win: decision.winner === "bot" ? weight : 0,
    loss: decision.winner === "player" ? weight : 0,
  };
}

export class Expression {
  readonly bones: Object3D[];
  private readonly head: Object3D;
  private readonly neck: Object3D;
  private readonly chest: Object3D;
  private readonly eyes: Object3D[];
  private readonly fingers: Object3D[];

  constructor(model: Object3D) {
    this.head = joint(model, "Head");
    this.neck = joint(model, "neck_01");
    this.chest = joint(model, "spine_03");
    this.eyes = [joint(model, "eye_l"), joint(model, "eye_r")];
    this.fingers = ["index", "middle", "ring", "pinky"].flatMap(
      (name) => [1, 2, 3].map((n) => joint(model, name + "_0" + n + "_l")),
    );
    this.bones = [this.head, this.neck, this.chest, ...this.eyes, ...this.fingers];
  }

  apply(training: Training | Duel, age: number, motion: Motion, free: Limb, gaze?: Gaze): void {
    const { win, loss, look } = gesture(training, age);
    const time = age / SIMULATION_HZ;
    const fade = smoothstep(time, 0, 0.26);
    const ready = (1 - motion.feed) * (1 - (motion.stroke?.load ?? 0)) * (1 - motion.contact);
    const inhale = Math.sin(time * 2.45) + 0.18 * Math.sin(time * 4.9);
    const lift = win * ready;
    const dip = loss * ready;
    turn(this.chest, 0.028 * inhale * ready * fade - 0.105 * lift + 0.095 * dip);
    if (lift || dip)
      this.react(free, lift, dip);
    // Pick up the next toss as the free hand returns to its starting pose.
    const setup = training.decision && motion.hold > 0;
    const toss = motion.remote?.toss ?? (motion.serving ? BOT_TOSS : MACHINE_OUTLET);
    const weight = setup ? motion.hold : look * (motion.feed + (1 - motion.feed) * fade);
    watch(this.head, this.neck, setup ? toss : gaze?.head ?? training.ball.position, weight);
    for (const eye of this.eyes)
      focus(eye, setup ? toss : gaze?.eyes ?? training.ball.position, weight);
  }

  private react(free: Limb, lift: number, dip: number): void {
    turn(this.head, 0.23 * dip + 0.055 * lift, 0.10 * dip, -0.06 * dip);
    turn(free.middle, -0.92 * lift + 0.28 * dip, -0.23 * lift);
    if (!lift)
      return;
    turn(free.end, 0.16 * lift);
    // Close the hand before the forearm reaches the top of its arc.
    const curl = smoothstep(lift, 0, 0.78);
    for (const [index, bone] of this.fingers.entries())
      bone.rotateX((index % 3 === 1 ? 1.05 : 0.72) * curl);
  }
}
