import { Bone, Group } from "three";

export type Stance = "ready" | "standing";
type Side = -1 | 1;

interface Limb {
  upper: Bone;
  lower: Bone;
  end: Bone;
}

interface SideRig {
  side: Side;
  arm: Limb;
  leg: Limb;
}

export interface PlayerRig {
  root: Group;
  pelvis: Bone;
  spine: Bone;
  head: Bone;
  sides: [SideRig, SideRig];
}

function joint(parent: Group | Bone, name: string, x: number, y: number): Bone {
  const bone = new Bone();
  bone.name = name;
  bone.position.set(x, y, 0);
  parent.add(bone);
  return bone;
}

function limbs(pelvis: Bone, chest: Bone, side: Side): SideRig {
  const name = side < 0 ? "Right" : "Left";
  const shoulder = joint(chest, name + " shoulder", side * 0.19, 0);
  const elbow = joint(shoulder, name + " elbow", 0, -0.307);
  const wrist = joint(elbow, name + " wrist", 0, -0.26);
  const hip = joint(pelvis, name + " hip", side * 0.096, 0);
  const knee = joint(hip, name + " knee", 0, -0.438);
  const ankle = joint(knee, name + " ankle", 0, -0.423);
  return {
    side,
    arm: { upper: shoulder, lower: elbow, end: wrist },
    leg: { upper: hip, lower: knee, end: ankle },
  };
}

// Metres. Local +Z faces the opponent, so the player's right hand is at -X.
export function createRig(): PlayerRig {
  const root = new Group();
  const pelvis = joint(root, "Pelvis", 0, 0);
  const spine = joint(pelvis, "Spine", 0, 0.034);
  const chest = joint(spine, "Chest", 0, 0.445);
  const neck = joint(chest, "Neck", 0, 0.09);
  const head = joint(neck, "Head", 0, 0.135);
  const rig: PlayerRig = {
    root,
    pelvis,
    spine,
    head,
    sides: [limbs(pelvis, chest, -1), limbs(pelvis, chest, 1)],
  };
  setStance(rig, "ready");
  return rig;
}

function poseSide({ arm, leg, side }: SideRig, ready: boolean): void {
  leg.upper.rotation.set(ready ? -0.5 : -0.055, 0, side * (ready ? 0.25 : 0.095), "ZXY");
  leg.lower.rotation.x = ready ? 0.81 : 0.1;
  leg.end.quaternion.copy(leg.upper.quaternion).multiply(leg.lower.quaternion).invert();
  leg.end.rotateY(side * (ready ? 0.28 : 0.12));

  arm.upper.rotation.set(ready ? -0.33 : -0.04, 0, side * (ready ? 0.36 : 0.2), "ZXY");
  const reach = side < 0 ? 0.23 : 0.48;
  arm.lower.rotation.set(ready ? -1.58 : -0.22, -side * (ready ? reach : 0.08), 0, "YXZ");
  if (side < 0 && !ready)
    arm.end.rotation.set(-0.49, 0.25, -0.26);
  else
    arm.end.rotation.set(0, 0, 0);
}

export function setStance(rig: PlayerRig, stance: Stance): void {
  const ready = stance === "ready";
  rig.spine.rotation.x = ready ? 0.24 : 0;
  rig.head.rotation.x = -rig.spine.rotation.x + 0.025;
  for (const limb of rig.sides)
    poseSide(limb, ready);
  // Both poses are symmetric from the hips down. Keep the soles on local Y = 0.
  const { leg } = rig.sides[0];
  const ankle = leg.end.position.clone().applyQuaternion(leg.lower.quaternion);
  ankle.add(leg.lower.position).applyQuaternion(leg.upper.quaternion);
  rig.pelvis.position.y = 0.088 - ankle.y;
  rig.root.updateMatrixWorld(true);
}
