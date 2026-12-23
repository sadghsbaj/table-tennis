import { MeshStandardMaterial, type Bone } from "three";

import { createRacket } from "../court/equipment";
import { box, cylinder, finish, paint } from "../court/model";

import { addHead } from "./head";
import { createRig, type PlayerRig } from "./rig";
import { contour, limbSkin, oval } from "./shape";

type Kit = Record<"skin" | "navy" | "blue" | "teal" | "chalk" | "coral", MeshStandardMaterial>;

function kit(): Kit {
  return {
    skin: finish(0xffb78b, 0.9),
    navy: finish(0x162b49),
    blue: finish(0x203b5a),
    teal: finish(0x00b8b2),
    chalk: finish(0xfff9eb),
    coral: finish(0xff6639),
  };
}

type LimbPair = PlayerRig["sides"][number];

function jersey(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#00aba8";
  ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = "#008b95";
  ctx.fill(new Path2D("M0 415 L760 150 L1024 415 V512 H0Z"));
  ctx.fillStyle = "#12304e";
  ctx.fill(new Path2D("M0 0 H1024 V240 L760 100 L615 140 L256 70 L0 215Z"));
  ctx.fill(new Path2D("M168 0 H313 L398 512 H188Z M694 0 H860 L800 512 H630Z"));
  ctx.fillStyle = "#eaffeb";
  ctx.fill(new Path2D("M339 86 L614 140 L692 119 L690 127 L615 149 L339 92Z"));
  ctx.fillStyle = "#ff693c";
  ctx.fill(new Path2D("M346 93 L544 135 L350 113Z M373 456 L620 326 L372 475Z"));
  ctx.fillStyle = "#fff8e4";
  ctx.font = "italic 900 60px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("RALLY", 512, 231);
  ctx.font = "italic 900 180px sans-serif";
  ctx.fillText("01", 0, 335);
  ctx.fillText("01", 1024, 335);
  ctx.font = "bold 30px monospace";
  ctx.fillText("R A L L Y", 0, 167);
  ctx.fillText("R A L L Y", 1024, 167);
  ctx.transform(1, 0, -0.32, 1, 490, 65);
  for (let i = 0; i < 3; i++)
    ctx.fillRect(13 * i, 0, 9, 24);
}

function torso({ spine, pelvis }: PlayerRig, colors: Kit): void {
  contour(
    pelvis,
    colors.navy,
    [
      [-0.125, 0, 0],
      [-0.116, 0.096, 0.085],
      [-0.085, 0.165, 0.122],
      [-0.018, 0.19, 0.128],
      [0.034, 0.162, 0.115],
      [0.043, 0, 0],
    ],
  );
  cylinder(spine, colors.skin, 0.052, 0.144, [0, 0.514, 0]);
  const shirt = new MeshStandardMaterial({ map: paint(1024, 512, jersey), roughness: 0.9 });
  contour(
    spine,
    shirt,
    [
      [-0.054, 0.151, 0.107],
      [-0.047, 0.187, 0.135],
      [-0.022, 0.188, 0.135],
      [0.012, 0.178, 0.132],
      [0.044, 0.184, 0.136],
      [0.123, 0.156, 0.117],
      [0.235, 0.166, 0.119],
      [0.34, 0.199, 0.143, 0.008],
      [0.404, 0.206, 0.129, 0.004],
      [0.46, 0.218, 0.094],
      [0.482, 0.168, 0.082],
      [0.508, 0.069, 0.07],
      [0.51, 0.055, 0.055],
    ],
    64,
  );
  cylinder(spine, colors.teal, 0.081, 0.02, [0, 0.505, 0]);
  cylinder(spine, colors.navy, 0.075, 0.01, [0, 0.515, 0]);
}

function shoe(ankle: Bone, colors: Kit): void {
  const sole = box(ankle, colors.navy, [0.126, 0.027, 0.286], [0, -0.0745, 0.055], 0.013);
  sole.name = "Outsole";
  box(ankle, colors.chalk, [0.128, 0.039, 0.29], [0, -0.055, 0.055], 0.019);
  contour(
    ankle,
    colors.chalk,
    [
      [-0.058, 0.064, 0.149, 0.055],
      [-0.024, 0.064, 0.142, 0.056],
      [-0.002, 0.059, 0.12, 0.037],
      [0.029, 0.056, 0.085, 0.006],
      [0.04, 0.048, 0.076, 0],
      [0.04, 0, 0],
    ],
  );
  oval(ankle, colors.teal, [0, -0.004, -0.036], [0.062, 0.051, 0.058]);
  box(ankle, colors.coral, [0.043, 0.024, 0.017], [0, 0.04, -0.076], 0.005);
  for (const face of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      box(
        ankle,
        colors.teal,
        [0.013, 0.05, 0.014],
        [face * 0.058, -0.014, 0.018 + i * 0.025],
        0.004,
      ).rotation.x = -0.51;
    }
  }
  for (let i = 0; i < 4; i++) {
    box(ankle, colors.navy, [0.058, 0.01, 0.01], [0, 0.043 - i * 0.0075, 0.065 + i * 0.017], 0.004);
  }
}

function legs({ leg }: LimbPair, colors: Kit): void {
  limbSkin(
    leg.upper,
    leg.lower,
    colors.skin,
    [
      [-0.29, 0.037, 0.043],
      [-0.233, 0.043, 0.05, -0.006],
      [-0.185, 0.052, 0.061, -0.012],
      [-0.143, 0.058, 0.068, -0.014],
      [-0.113, 0.057, 0.067, -0.012],
      [-0.078, 0.051, 0.059, -0.006],
      [-0.047, 0.046, 0.052, 0.002],
      [-0.025, 0.046, 0.05, 0.006],
      [-0.012, 0.048, 0.051, 0.009],
      [0, 0.049, 0.052, 0.009],
      [0.016, 0.05, 0.053, 0.007],
      [0.032, 0.052, 0.056, 0.004],
      [0.06, 0.058, 0.063, 0.002],
      [0.106, 0.067, 0.076, 0.003],
      [0.165, 0.076, 0.088, 0.004],
      [0.21, 0.086, 0.096, 0.004],
    ],
    -1,
  );
  contour(
    leg.upper,
    colors.navy,
    [
      [-0.292, 0.062, 0.065],
      [-0.292, 0.091, 0.102],
      [-0.29, 0.105, 0.116],
      [-0.25, 0.106, 0.118],
      [-0.178, 0.101, 0.124],
      [-0.046, 0.108, 0.131],
      [0.018, 0.095, 0.108],
      [0.061, 0.065, 0.073],
      [0.073, 0, 0],
    ],
  );
  cylinder(leg.upper, colors.teal, 0.108, 0.013, [0, -0.276, 0]).scale.z = 1.095;
  contour(
    leg.lower,
    colors.chalk,
    [
      [-0.45, 0.043, 0.052],
      [-0.389, 0.045, 0.054],
      [-0.363, 0.047, 0.054],
      [-0.342, 0.043, 0.049],
      [-0.24, 0.054, 0.061, -0.007],
      [-0.237, 0.04, 0.041],
    ],
  );
  for (const y of [-0.252, -0.271])
    cylinder(leg.lower, colors.navy, 0.054, 0.01, [0, y, -0.006]).scale.z = 1.15;
  shoe(leg.end, colors);
}

function hand(wrist: Bone, colors: Kit, side: number): void {
  const holding = side < 0;
  contour(
    wrist,
    colors.skin,
    [
      [-0.097, 0, 0],
      [-0.09, 0.015, 0.036],
      [-0.077, 0.021, 0.043],
      [-0.055, 0.026, 0.043],
      [-0.025, 0.025, 0.036],
      [0.008, 0.025, 0.032],
      [0.022, 0, 0],
    ],
  );
  for (let i = 0; i < 4; i++) {
    const z = 0.03 - 0.02 * i;
    const finger = contour(
      wrist,
      colors.skin,
      holding
        ? [
          [-0.027, 0, 0, 0, 0.019],
          [-0.029, 0.007, 0.008, 0, 0.012],
          [-0.027, 0.009, 0.009, 0, 0.004],
          [-0.018, 0.01, 0.01],
          [0.012, 0.011, 0.01],
          [0.025, 0.012, 0.011, 0, 0.006],
          [0.031, 0.009, 0.009, 0, 0.014],
          [0.031, 0, 0, 0, 0.022],
        ]
        : [
          [-0.081, 0, 0, 0, -0.025],
          [-0.078, 0.006, 0.007, 0, -0.023],
          [-0.071, 0.008, 0.008, 0, -0.019],
          [-0.052, 0.009, 0.009, 0, -0.009],
          [-0.033, 0.01, 0.01, 0, -0.003],
          [-0.008, 0.011, 0.01],
          [0.009, 0.011, 0.01],
          [0.018, 0, 0],
        ],
      12,
    );
    if (holding) {
      finger.position.set(0.004 - z * 0.36, -0.096, z);
      finger.rotation.z = Math.PI / 2;
    } else {
      finger.position.set(0, -0.081, z);
      finger.rotation.set(-z * 1.65, 0, -0.12 - 0.06 * i);
      finger.scale.y = 1 - (i - 1) ** 2 * 0.065;
    }
  }
  const thumb = contour(
    wrist,
    colors.skin,
    [
      [-0.054, 0, 0, 0, side * 0.009],
      [-0.05, 0.009, 0.009, 0, side * 0.007],
      [-0.036, 0.012, 0.012],
      [-0.014, 0.014, 0.013],
      [0.009, 0.017, 0.018],
      [0.031, 0, 0],
    ],
    16,
  );
  thumb.position.set(-side * 0.018, -0.042, 0.022);
  thumb.rotation.set(-0.45, 0, -side * (holding ? 0.23 : 0.57));
  if (holding) {
    const paddle = createRacket();
    paddle.name = "Racket";
    paddle.rotation.set(0, Math.PI - 0.45, Math.PI);
    paddle.position.set(-0.049, -0.066, 0.113);
    wrist.add(paddle);
  }
}

function arms({ arm, side }: LimbPair, colors: Kit): void {
  contour(
    arm.upper,
    colors.blue,
    [
      [-0.18, 0.045, 0.046],
      [-0.18, 0.074, 0.078],
      [-0.145, 0.078, 0.084],
      [-0.044, 0.078, 0.098],
      [-0.004, 0.075, 0.091],
      [0.025, 0.061, 0.078, 0, -side * 0.013],
      [0.043, 0.046, 0.061, 0, -side * 0.037],
      [0.052, 0, 0, 0, -side * 0.08],
    ],
  );
  cylinder(arm.upper, colors.coral, 0.078, 0.02, [0, -0.166, 0]).scale.z = 1.06;
  cylinder(arm.upper, colors.chalk, 0.079, 0.006, [0, -0.147, 0]).scale.z = 1.075;
  limbSkin(
    arm.upper,
    arm.lower,
    colors.skin,
    [
      [-0.27, 0.026, 0.032],
      [-0.221, 0.029, 0.035],
      [-0.17, 0.033, 0.039],
      [-0.122, 0.04, 0.045],
      [-0.092, 0.044, 0.049],
      [-0.065, 0.045, 0.049],
      [-0.044, 0.043, 0.046, -0.002],
      [-0.022, 0.04, 0.041, -0.003],
      [-0.012, 0.039, 0.039, -0.004],
      [0, 0.038, 0.038, -0.005],
      [0.012, 0.038, 0.039, -0.004],
      [0.024, 0.038, 0.04, -0.002],
      [0.05, 0.042, 0.047],
      [0.08, 0.048, 0.055, 0.003],
      [0.118, 0.054, 0.061, 0.002],
      [0.156, 0.057, 0.063],
    ],
    1,
  );
  cylinder(arm.lower, colors.teal, 0.038, 0.062, [0, -0.222, 0]).scale.z = 1.13;
  cylinder(arm.lower, colors.chalk, 0.039, 0.009, [0, -0.239, 0]).scale.z = 1.13;
  hand(arm.end, colors, side);
}

export function createPlayer(): PlayerRig {
  const rig = createRig();
  const colors = kit();
  torso(rig, colors);
  addHead(rig.head);
  for (const pair of rig.sides) {
    arms(pair, colors);
    legs(pair, colors);
  }
  return rig;
}
