import { Vector3, type Bone } from "three";
import { expect, test } from "vitest";

import { createRig, setStance } from "./rig";

function point(joint: Bone): Vector3 {
  return joint.getWorldPosition(new Vector3());
}

test("both poses ground both feet and keep their soles level", () => {
  const rig = createRig();
  for (const pose of ["ready", "standing"] as const) {
    setStance(rig, pose);
    for (const { leg } of rig.sides) {
      for (const z of [-0.08, 0.19]) {
        const sole = leg.end.localToWorld(new Vector3(0, -0.088, z));
        expect(sole.y).toBeCloseTo(0, 6);
      }
    }
  }
});

test(
  "ready stance lowers the head, widens the base and brings the racket arm forward",
  () => {
    const rig = createRig();
    const { arm, leg } = rig.sides[0];
    const readyHead = point(rig.head);
    const readyWrist = point(arm.end);
    const readyFoot = point(leg.end);
    expect(readyWrist.x).toBeLessThan(0);
    expect(readyWrist.z).toBeGreaterThan(point(arm.lower).z);
    setStance(rig, "standing");
    expect(point(rig.head).y).toBeGreaterThan(readyHead.y);
    expect(point(leg.end).x).toBeGreaterThan(readyFoot.x);
    expect(point(arm.end).z).toBeLessThan(readyWrist.z);
    setStance(rig, "ready");
    expect(point(arm.end)).toEqual(readyWrist);
  },
);

test("changing stance preserves limb lengths on both sides", () => {
  const rig = createRig();
  for (const pose of ["standing", "ready"] as const) {
    setStance(rig, pose);
    for (const { arm, leg } of rig.sides) {
      expect(point(arm.upper).distanceTo(point(arm.lower))).toBeCloseTo(0.307, 6);
      expect(point(arm.lower).distanceTo(point(arm.end))).toBeCloseTo(0.26, 6);
      expect(point(leg.upper).distanceTo(point(leg.lower))).toBeCloseTo(0.438, 6);
      expect(point(leg.lower).distanceTo(point(leg.end))).toBeCloseTo(0.423, 6);
    }
  }
});
