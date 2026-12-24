import { TABLE } from "@table-tennis/game";
import { Mesh, type Object3D } from "three";

import type { FlightPath } from "./trajectory";

const POST = TABLE.width / 2 + TABLE.netOverhang - TABLE.postRadius;
const RELEASE = 0.24;

function part(parent: Object3D, name: string): (x: number, bend: number) => void {
  const mesh = parent.getObjectByName(name);
  if (!(mesh instanceof Mesh))
    throw new Error("Missing " + name);
  const position = mesh.geometry.getAttribute("position");
  const rest = position.clone();
  // Both layers use the same bend along the tape. Fix the base and the posts.
  const weights = new Float32Array(position.count);
  const span = name === "Net tape" ? POST - TABLE.postRadius : POST;
  for (let i = 0; i < position.count; i++) {
    const horizontal = Math.min(1, Math.max(0, (span - Math.abs(rest.getX(i))) / 0.15));
    const height = (mesh.position.y + rest.getY(i) - TABLE.height) / TABLE.netHeight;
    weights[i] = horizontal * (name === "Net tape" ? 1 : Math.sin(height * Math.PI / 2));
  }
  return (x: number, bend: number): void => {
    for (let i = 0; i < position.count; i++) {
      const dx = (rest.getX(i) - x) / 0.19;
      position.setZ(i, rest.getZ(i) + bend * Math.exp(-dx * dx) * (weights[i] ?? 0));
    }
    position.needsUpdate = true;
  };
}

type NetPath = Pick<FlightPath, "contacts">;

function lastImpulse(path: NetPath, time: number): FlightPath["impact"] {
  for (let i = path.contacts.length - 1; i >= 0; i--) {
    const hit = path.contacts.at(i);
    if (!hit || hit.time > time)
      continue;
    if (time - hit.time >= RELEASE)
      return;
    if (hit.kind === "net" || hit.kind === "cord")
      return hit;
  }
}

// A visual response driven by the most recent impulse. Rewinding the timeline
// must give the same pose without integrating a second simulation.
export function createNetMotion(parent: Object3D): (path: NetPath, time: number) => void {
  const fabric = part(parent, "Net");
  const tape = part(parent, "Net tape");
  let moving = false;
  return (path, time) => {
    const hit = lastImpulse(path, time);
    if (!hit && !moving)
      return;
    let bend = 0;
    if (hit) {
      const elapsed = time - hit.time;
      const change = hit.incoming.velocity.z - hit.outgoing.velocity.z;
      const amplitude = Math.max(-0.035, Math.min(0.035, change * 0.008));
      bend = amplitude * Math.sin(84 * elapsed) * Math.exp(-21 * elapsed);
    }
    const x = hit?.point.x ?? 0;
    fabric(x, bend);
    tape(x, bend);
    moving = !!hit;
  };
}
