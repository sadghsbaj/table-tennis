import { Group, MeshStandardMaterial, type Bone } from "three";

import { finish, paint } from "../court/model";

import { contour, oval } from "./shape";

const ink = "#192133";

function eye(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#fff9ec";
  const opening = new Path2D("M15 12 Q31 -5 62 4 Q57 27 35 25 Q21 23 15 12");
  ctx.fill(opening);
  ctx.save();
  ctx.clip(opening);
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.ellipse(36, 11, 13, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#268787";
  ctx.beginPath();
  ctx.arc(36, 12, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.ellipse(36, 9, 6, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(31, 7, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = ink;
  ctx.fill(new Path2D("M14 13 Q24 -4 57 1 L68 -2 L60 9 Q45 0 29 6 Q20 9 14 13"));
  ctx.fill(new Path2D("M12 -11 Q42 -28 60 -21 L71 -15 Q50 -21 19 -6 Q14 -6 12 -11"));
  ctx.fillStyle = "#a85c4c";
  ctx.fill(new Path2D("M39 26 Q54 25 58 16 Q55 26 39 26"));
  const blush = ctx.createRadialGradient(57, 39, 0, 57, 39, 27);
  blush.addColorStop(0, "#f2755860");
  blush.addColorStop(1, "#f2755800");
  ctx.fillStyle = blush;
  ctx.fillRect(29, 11, 56, 56);
}

function face(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#ffb78b";
  ctx.fillRect(0, 0, 2048, 840);
  ctx.translate(1024, 420);
  ctx.scale(2.94, 840 / 296);
  eye(ctx);
  ctx.scale(-1, 1);
  eye(ctx);
  ctx.fillStyle = "#743941";
  ctx.fill(new Path2D("M-24 81 Q-5 87 23 77 Q4 91 -24 81"));
  ctx.fillStyle = "#d47b64";
  ctx.fill(new Path2D("M-8 92 Q1 95 8 91 Q4 97 -8 92"));
}

function hair(parent: Bone): void {
  const dark = finish(0x152037, 0.87);
  const mid = finish(0x22304a, 0.8);
  const light = finish(0x304462, 0.77);
  oval(parent, dark, [0, 0.058, -0.035], [0.132, 0.13, 0.135]);
  oval(parent, dark, [0, -0.004, -0.096], [0.106, 0.097, 0.064]);
  contour(
    parent,
    finish(0x04aba9),
    [
      [0.034, 0.124, 0.139, -0.008],
      [0.038, 0.127, 0.142, -0.008],
      [0.07, 0.13, 0.14, -0.01],
      [0.073, 0.126, 0.138, -0.01],
    ],
  );
  // Each lock has a swept tip and a broader root buried in the crown.
  for (let i = 0; i < 13; i++) {
    const lock = new Group();
    lock.rotation.y = Math.PI * 2 * i / 13;
    parent.add(lock);
    const fall = i === 1 || i === 11 ? 0.027 : 0.045 + 0.02 * Math.sin(i * 3);
    const tip = i === 1 ? -0.057 : -0.038;
    contour(
      lock,
      i % 3 === 1 ? mid : dark,
      [
        [fall, 0, 0, 0.143, tip],
        [fall + 0.034, 0.025, 0.014, 0.137, tip * 0.53],
        [0.115, 0.052, 0.033, 0.103, 0.006],
        [0.154, 0.048, 0.037, 0.073, 0.016],
        [0.18, 0.012, 0.008, 0.044, 0.024],
        [0.181, 0, 0, 0.042, 0.025],
      ],
      12,
    );
  }
  for (const side of [-1, 1]) {
    oval(parent, dark, [side * 0.112, 0.013, 0.035], [0.014, 0.05, 0.025]);
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.039;
    const h = 0.21 - Math.abs(i) * 0.012;
    contour(
      parent,
      i === 1 ? light : mid,
      [
        [0.1, 0, 0, -0.022, x],
        [0.135, 0.052, 0.088, -0.018, x],
        [0.169, 0.044, 0.071, 0.004, x + 0.01],
        [h - 0.012, 0.023, 0.033, -0.022, x + 0.038],
        [h, 0, 0, -0.052, x + 0.059],
      ],
      16,
    );
  }
}

export function addHead(parent: Bone): void {
  const skin = finish(0xffb78b);
  const faceMaterial = new MeshStandardMaterial({ map: paint(2048, 840, face), roughness: 0.9 });
  contour(
    parent,
    faceMaterial,
    [
      [-0.148, 0, 0, 0.05],
      [-0.141, 0.032, 0.038, 0.051],
      [-0.121, 0.062, 0.071, 0.026],
      [-0.095, 0.086, 0.092, 0.012],
      [-0.051, 0.107, 0.112],
      [-0.016, 0.113, 0.117],
      [0.032, 0.116, 0.121],
      [0.078, 0.114, 0.117],
      [0.121, 0.09, 0.093],
      [0.148, 0, 0],
    ],
    64,
  );
  contour(
    parent,
    skin,
    [
      [-0.056, 0, 0, 0.11],
      [-0.049, 0.01, 0.01, 0.114],
      [-0.043, 0.009, 0.012, 0.116],
      [-0.014, 0.005, 0.004, 0.114],
    ],
    12,
  );
  const inner = finish(0xd97b60);
  for (const side of [-1, 1]) {
    oval(parent, skin, [side * 0.113, -0.038, 0], [0.022, 0.036, 0.019]);
    oval(parent, inner, [side * 0.12, -0.038, 0.013], [0.01, 0.021, 0.006]);
  }
  hair(parent);
}
