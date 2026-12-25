import { BLADE, type PaddlePose } from "@table-tennis/game";
import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  MathUtils,
  Mesh,
  Shape,
  type Object3D,
} from "three";

import { contactShadow } from "./contact-shadow";
import { box, finish } from "./model";

function colors(red: boolean, partner: boolean, teammate: boolean): [number, number] {
  if (teammate)
    return [0x208de5, 0xd7f4ff];
  return red ? [0xf22939, 0xb41a2e] : [0x15233c, partner ? 0x46dfce : 0x344862];
}

function blade(parent: Group, partner: boolean, teammate: boolean): void {
  const { radius, thickness, stretch, rubberRadius, rubberThickness } = BLADE;
  const ply = new CylinderGeometry(radius, radius, thickness, 64);
  const core = new Mesh(ply, finish(0xffcd85));
  core.rotation.x = Math.PI / 2;
  core.scale.z = stretch;
  parent.add(core);
  const sheet = new CylinderGeometry(rubberRadius, rubberRadius, rubberThickness, 64);
  for (const side of [-1, 1]) {
    const red = side > 0 !== partner;
    const [color, mark] = colors(red, partner, teammate);
    const rubber = finish(color, 0.83);
    const face = new Mesh(sheet, rubber);
    face.rotation.x = Math.PI / 2;
    face.position.z = side * (thickness + rubberThickness) / 2;
    face.scale.z = stretch;
    parent.add(face);
    const ink = finish(mark);
    for (const i of [-1, 0, 1])
      box(
        parent,
        ink,
        [0.0035, 0.009, 0.0004],
        [0.0054 * i, 0.05, side * (thickness / 2 + rubberThickness + 0.00005)],
      ).rotation.z = -0.32;
  }
}

function handle(parent: Group): void {
  const grip = new Shape();
  grip.moveTo(-0.014, -0.068);
  grip.quadraticCurveTo(0, -0.064, 0.014, -0.068);
  grip.quadraticCurveTo(0.009, -0.11, 0.016, -0.17);
  grip.quadraticCurveTo(0, -0.175, -0.016, -0.17);
  grip.quadraticCurveTo(-0.009, -0.11, -0.014, -0.068);
  const geometry = new ExtrudeGeometry(
    grip,
    {
      depth: 0.016,
      bevelThickness: 0.004,
      bevelSize: 0.002,
      bevelSegments: 4,
      curveSegments: 10,
    },
  );
  const handle = new Mesh(geometry, finish(0x182940));
  handle.position.z = -0.008;
  parent.add(handle);
  const teal = finish(0x21c8b3);
  const maple = finish(0xffcf88);
  box(parent, maple, [0.036, 0.105, 0.006], [0, -0.119, 0], 0.002);
  for (const side of [-1, 1]) {
    for (const x of [-0.005, 0.005])
      box(parent, teal, [0.003, 0.097, 0.001], [x, -0.119, side * 0.012]);
    box(parent, maple, [0.004, 0.097, 0.001], [0, -0.119, side * 0.012]);
  }
}

export type DrawPaddle = (previous: PaddlePose, current: PaddlePose, alpha: number) => void;

export function poseBlade(
  paddle: Object3D,
  previous: PaddlePose,
  current: PaddlePose,
  alpha: number,
): void {
  paddle.position.lerpVectors(previous.position, current.position, alpha);
  paddle.rotation.set(
    MathUtils.lerp(previous.pitch, current.pitch, alpha),
    MathUtils.lerp(previous.yaw, current.yaw, alpha),
    MathUtils.lerp(previous.roll, current.roll, alpha),
  );
}

export function paddleModel(partner: boolean, teammate = false): Group {
  const paddle = new Group();
  blade(paddle, partner, teammate);
  handle(paddle);
  // The hall bakes its shadow map once. Keep the moving blade out of it.
  paddle.traverse((part) => part.castShadow = false);
  return paddle;
}

export function createPracticePaddle(parent: Object3D, teammate = false): DrawPaddle {
  const paddle = paddleModel(false, teammate);
  const shadow = contactShadow(parent, 0.22, 0.1, BLADE.radius);
  parent.add(paddle);
  return (previous, current, alpha) => {
    poseBlade(paddle, previous, current, alpha);
    shadow(paddle.position);
  };
}
