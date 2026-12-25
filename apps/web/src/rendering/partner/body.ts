import { Group, Vector3, type Object3D } from "three";
import type { BodySweep, PaddlePose, PartnerBody, Training } from "@table-tennis/game";

import { joint } from "./limb";
import type { PoseActor } from "./actor";

interface Anchor {
  bone: Object3D;
  offset: Vector3;
}

function segment(): { a: Vector3; b: Vector3 } {
  return { a: new Vector3(), b: new Vector3() };
}

interface Capsule extends BodySweep {
  a: Anchor;
  b: Anchor;
  from: ReturnType<typeof segment>;
  to: ReturnType<typeof segment>;
}

function capsule(part: BodySweep["part"], radius: number, a: Anchor, b: Anchor): Capsule {
  return { part, radius, a, b, from: segment(), to: segment() };
}

// Metres in the fitted rig's local bone frames. Overlap the three torso
// capsules so a central drive cannot slip between the ribs and the waist.
function buildBody(model: Object3D): Capsule[] {
  const anchor = (name: string, x = 0, y = 0, z = 0): Anchor => ({
    bone: joint(model, name),
    offset: new Vector3(x, y, z),
  });
  const parts = [
    capsule("head", 0.098, anchor("Head", 0, 0.076, 0.022), anchor("Head", 0, 0.174, 0.02)),
    capsule("torso", 0.078, anchor("neck_01"), anchor("Head", 0, 0.035)),
    capsule("torso", 0.137, anchor("pelvis", 0, 0.028, 0.004), anchor("spine_03", 0, 0.081, 0.016)),
  ];
  for (const side of ["l", "r"]) {
    const sign = side === "l" ? 1 : -1;
    const elbow = anchor("lowerarm_" + side);
    const wrist = anchor("hand_" + side);
    const knee = anchor("calf_" + side);
    const ankle = anchor("foot_" + side);
    parts.push(
      capsule(
        "torso",
        0.094,
        anchor("pelvis", sign * 0.068, 0.001, 0.012),
        anchor("spine_03", sign * 0.115, 0.132, 0.019),
      ),
      capsule("arm", 0.066, anchor("upperarm_" + side), elbow),
      capsule("arm", 0.045, elbow, wrist),
      capsule("hand", 0.038, wrist, anchor("middle_01_" + side)),
      capsule("leg", 0.082, anchor("thigh_" + side, -sign * 0.03, 0.197, -0.015), knee),
      capsule("leg", 0.054, knee, ankle),
      capsule("foot", 0.047, ankle, anchor("ball_" + side, 0, 0.048, 0.013)),
    );
  }
  return parts;
}

// Sample fixed tick boundaries, never the pose left by the last display
// frame. The visual pass resamples the same rig at its interpolated age.
export function createBody(model: Object3D, animate: PoseActor): PartnerBody {
  const parts = buildBody(model);
  const blade = new Group();
  function sample(training: Training, pose: PaddlePose, age: number, end: "from" | "to"): void {
    blade.position.copy(pose.position);
    blade.rotation.set(pose.pitch, pose.yaw, pose.roll);
    animate(blade, training, age, null);
    model.updateMatrixWorld(true);
    for (const part of parts) {
      part[end].a.copy(part.a.offset).applyMatrix4(part.a.bone.matrixWorld);
      part[end].b.copy(part.b.offset).applyMatrix4(part.b.bone.matrixWorld);
    }
  }
  // Consecutive ticks share a boundary. A new feed or a skipped stretch
  // has a different previous pose and needs both samples again.
  let last: PaddlePose | undefined;
  return (training, previous) => {
    if (previous === last) {
      for (const part of parts) {
        const swap = part.from;
        part.from = part.to;
        part.to = swap;
      }
    } else {
      sample(training, previous, training.age - 1, "from");
    }
    sample(training, training.partner, training.age, "to");
    last = training.partner;
    return parts;
  };
}
