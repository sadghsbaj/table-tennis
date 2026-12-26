import { BLADE, type Appearance, type PaddlePose } from "@table-tennis/game";
import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  MathUtils,
  Mesh,
  Shape,
  type MeshStandardMaterial,
  type Object3D,
} from "three";

import { paddles } from "../partner/palette";

import { contactShadow } from "./contact-shadow";
import { box, finish } from "./model";

type Finish = Appearance["paddle"];

interface Coating {
  rubber: MeshStandardMaterial;
  mark: MeshStandardMaterial;
  back: MeshStandardMaterial;
  reverse: MeshStandardMaterial;
  grip: MeshStandardMaterial;
  inlay: MeshStandardMaterial;
  change: (next: Finish) => void;
}

function coating(partner: boolean, teammate: boolean, style?: Finish): Coating {
  const design = paddles[style ?? "Classic"];
  const practice = teammate && !style;
  const rubber = finish(practice ? 0x208de5 : design.rubber, 0.83);
  const mark = finish(practice ? 0xd7f4ff : design.mark);
  const back = finish(practice ? 0x208de5 : 0x15233c, 0.83);
  const reverse = finish(
    practice ? 0xd7f4ff : style ? design.inlay : partner ? 0x46dfce : 0x344862,
  );
  const grip = finish(design.grip);
  const inlay = finish(design.inlay);
  function change(next: Finish): void {
    const paint = paddles[next];
    rubber.color.setHex(paint.rubber);
    mark.color.setHex(paint.mark);
    back.color.setHex(0x15233c);
    reverse.color.setHex(paint.inlay);
    grip.color.setHex(paint.grip);
    inlay.color.setHex(paint.inlay);
  }
  return { rubber, mark, back, reverse, grip, inlay, change };
}

function blade(parent: Group, partner: boolean, paint: Coating): void {
  const { radius, thickness, stretch, rubberRadius, rubberThickness } = BLADE;
  const ply = new CylinderGeometry(radius, radius, thickness, 64);
  const core = new Mesh(ply, finish(0xffcd85));
  core.rotation.x = Math.PI / 2;
  core.scale.z = stretch;
  parent.add(core);
  const sheet = new CylinderGeometry(rubberRadius, rubberRadius, rubberThickness, 64);
  for (const side of [-1, 1]) {
    const front = side > 0 !== partner;
    const face = new Mesh(sheet, front ? paint.rubber : paint.back);
    face.rotation.x = Math.PI / 2;
    face.position.z = side * (thickness + rubberThickness) / 2;
    face.scale.z = stretch;
    parent.add(face);
    const ink = front ? paint.mark : paint.reverse;
    for (const i of [-1, 0, 1])
      box(
        parent,
        ink,
        [0.0035, 0.009, 0.0004],
        [0.0054 * i, 0.05, side * (thickness / 2 + rubberThickness + 0.00005)],
      ).rotation.z = -0.32;
  }
}

function handle(parent: Group, paint: Coating): void {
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
  const handle = new Mesh(geometry, paint.grip);
  handle.position.z = -0.008;
  parent.add(handle);
  const accent = paint.inlay;
  const maple = finish(0xffcf88);
  box(parent, maple, [0.036, 0.105, 0.006], [0, -0.119, 0], 0.002);
  for (const side of [-1, 1]) {
    for (const x of [-0.005, 0.005])
      box(parent, accent, [0.003, 0.097, 0.001], [x, -0.119, side * 0.012]);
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

type PaddleModel = Group
& {
  rubber: MeshStandardMaterial;
  refinish: (next: Finish) => void;
};

export function paddleModel(partner: boolean, teammate = false, style?: Finish): PaddleModel {
  const paddle = new Group();
  const paint = coating(partner, teammate, style);
  blade(paddle, partner, paint);
  handle(paddle, paint);
  // The hall bakes its shadow map once. Keep the moving blade out of it.
  paddle.traverse((part) => part.castShadow = false);
  return Object.assign(paddle, { rubber: paint.rubber, refinish: paint.change });
}

export function createPracticePaddle(
  parent: Object3D,
  teammate = false,
  style?: Finish,
): DrawPaddle {
  const paddle = paddleModel(false, teammate, style);
  const shadow = contactShadow(parent, 0.22, 0.1, BLADE.radius);
  parent.add(paddle);
  return (previous, current, alpha) => {
    poseBlade(paddle, previous, current, alpha);
    shadow(paddle.position);
  };
}
