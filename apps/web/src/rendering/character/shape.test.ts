import { MeshStandardMaterial, Vector3 } from "three";
import { expect, test, vi } from "vitest";

import { disposeModel } from "../court/model";

import { createRig, setStance } from "./rig";
import { limbSkin } from "./shape";

test("the skin follows both bones and blends at the joint in either stance", () => {
  const rig = createRig();
  const { arm } = rig.sides[0];
  const skin = limbSkin(
    arm.upper,
    arm.lower,
    new MeshStandardMaterial(),
    [[-0.2, 0.03, 0.03], [0, 0.04, 0.04], [0.15, 0.05, 0.05]],
    1,
  );
  const rest = skin.geometry.getAttribute("position");
  const dispose = vi.spyOn(skin.skeleton, "dispose");
  for (const pose of ["standing", "ready"] as const) {
    setStance(rig, pose);
    for (let i = 0; i < rest.count; i++) {
      const vertex = new Vector3().fromBufferAttribute(rest, i);
      const upper = arm.upper.localToWorld(vertex.clone().add(arm.lower.position));
      const lower = arm.lower.localToWorld(vertex.clone());
      const expected = lower.lerp(upper, vertex.y === 0 ? 0.5 : Number(vertex.y > 0));
      const local = skin.getVertexPosition(i, new Vector3());
      expect(skin.boundingSphere?.containsPoint(local)).toBe(true);
      expect(skin.localToWorld(local).distanceTo(expected)).toBeLessThan(1e-6);
    }
  }
  disposeModel(rig.root);
  expect(dispose).toHaveBeenCalledOnce();
});
