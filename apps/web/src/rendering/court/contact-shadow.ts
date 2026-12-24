import { TABLE } from "@table-tennis/game";
import { MathUtils, type Object3D, type Vector3 } from "three";

import { softShadow } from "./model";

// Keep the hall's expensive sun shadows static. A soft overhead shadow
// tightens as the object drops. Crop the texture at the actual table edges.
export function contactShadow(parent: Object3D, width: number, depth: number, clearance: number): (
  position: Vector3,
) => void {
  const deck = softShadow(1, 1);
  const floor = softShadow(width, depth);
  parent.add(deck, floor);
  const map = deck.material.map;
  if (!map)
    throw new Error("Missing shadow gradient");

  return ({ x, y, z }) => {
    const height = Math.max(0, y - TABLE.height - clearance);
    const spread = 1 + 1.65 * height;
    const w = width * spread;
    const d = depth * spread;
    const left = x + height * 0.12 - w / 2;
    const front = z - height * 0.08 + d / 2;
    const x0 = Math.max(left, -TABLE.width / 2);
    const x1 = Math.min(left + w, TABLE.width / 2);
    const z0 = Math.max(front - d, -TABLE.length / 2);
    const z1 = Math.min(front, TABLE.length / 2);
    deck.visible = y > TABLE.height && x1 > x0 && z1 > z0;
    if (deck.visible) {
      deck.position.set((x0 + x1) / 2, TABLE.height + 0.0006, (z0 + z1) / 2);
      deck.scale.set(x1 - x0, z1 - z0, 1);
      map.offset.set((x0 - left) / w, (front - z1) / d);
      map.repeat.set((x1 - x0) / w, (z1 - z0) / d);
      deck.material.opacity = 0.92 / spread;
    }

    const outside = Math.max(Math.abs(x) - TABLE.width / 2, Math.abs(z) - TABLE.length / 2);
    floor.visible = outside > 0 && y > 0;
    if (floor.visible) {
      floor.position.set(x, 0.001, z);
      floor.scale.setScalar(1 + y * 1.65);
      floor.material.opacity = 0.72 * MathUtils.smoothstep(outside, 0, width) / floor.scale.x;
    }
  };
}
