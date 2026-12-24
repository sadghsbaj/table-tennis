import { BALL, MACHINE_OUTLET, TABLE } from "@table-tennis/game";
import { CylinderGeometry, Group, Mesh, SphereGeometry, type Object3D } from "three";

import { box, cylinder, finish } from "./model";

function hopper(parent: Group): void {
  const shell = finish(0x1d3c57);
  cylinder(parent, shell, 0.066, 0.1, [0, 0.338, -0.115]);
  const bin = new Mesh(new CylinderGeometry(0.15, 0.085, 0.11, 32), shell);
  bin.position.set(0, 0.433, -0.115);
  bin.castShadow = true;
  parent.add(bin);
  cylinder(parent, finish(0x27beb9), 0.15, 0.017, [0, 0.482, -0.115]);
  cylinder(parent, shell, 0.151, 0.01, [0, 0.495, -0.115]);
  const geometry = new SphereGeometry(BALL.radius, 16, 12);
  const ivory = finish(0xfff8df);
  for (let i = -3; i <= 3; i++) {
    const ball = new Mesh(geometry, ivory);
    ball.position.set(i * 0.04, 0.516 - 0.004 * Math.abs(i), -0.12 + 0.024 * (i % 2));
    parent.add(ball);
  }
}

// Anchor the nozzle to the simulation outlet. The three lamps give a short
// lead-in without drawing a prediction over the playing surface.
export function createLauncher(parent: Object3D): (ready: number) => void {
  const outlet = MACHINE_OUTLET;
  const body = new Group();
  body.position.set(outlet.x, TABLE.height, outlet.z);
  parent.add(body);
  const navy = finish(0x182b48);
  const shell = finish(0xfff9eb);
  const teal = finish(0x12a6a4);
  box(body, navy, [0.31, 0.032, 0.19], [0, 0.016, -0.085], 0.012);
  box(body, teal, [0.286, 0.012, 0.17], [0, 0.037, -0.085], 0.006);
  box(body, shell, [0.272, 0.122, 0.16], [0, 0.095, -0.085], 0.032);
  box(body, navy, [0.19, 0.044, 0.012], [0, 0.092, -0.002], 0.006);
  const lights = [-1, 0, 1].map((side) => {
    const lamp = finish(0x224357);
    box(body, lamp, [0.037, 0.017, 0.006], [side * 0.052, 0.092, 0.005], 0.003);
    return lamp;
  });
  for (const side of [-1, 1]) {
    const x = side * 0.118;
    box(body, shell, [0.048, 0.235, 0.135], [x, 0.217, -0.095], 0.024);
    box(body, teal, [0.022, 0.082, 0.006], [x, 0.243, -0.026], 0.003);
  }
  const head = new Group();
  head.position.y = outlet.y - TABLE.height;
  head.rotation.x = -0.42;
  body.add(head);
  box(head, navy, [0.2, 0.22, 0.19], [0, 0, -0.141], 0.065);
  cylinder(head, shell, 0.086, 0.045, [0, 0, -0.05]).rotation.x = Math.PI / 2;
  cylinder(head, teal, 0.068, 0.024, [0, 0, -0.023]).rotation.x = Math.PI / 2;
  cylinder(head, finish(0x081326), 0.055, 0.012, [0, 0, -0.014]).rotation.x = Math.PI / 2;
  hopper(body);
  return (ready) => {
    for (const [index, lamp] of lights.entries())
      lamp.emissive.setHex(ready > index / lights.length ? 0x30ffd6 : 0);
  };
}
