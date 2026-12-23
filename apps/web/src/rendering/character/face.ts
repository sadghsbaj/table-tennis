import { MeshStandardMaterial, type Bone } from "three";

import { paint } from "../court/model";

import { contour } from "./shape";

const ink = "#182037";

function eye(ctx: CanvasRenderingContext2D, side: number): void {
  ctx.save();
  ctx.scale(side, 1);
  const opening = new Path2D("M16 12 Q31 -5 61 6 Q56 24 38 25 Q22 24 16 12");
  ctx.fillStyle = "#fffbf3";
  ctx.fill(opening);
  ctx.save();
  ctx.clip(opening);
  const iris = ctx.createLinearGradient(0, 3, 0, 25);
  iris.addColorStop(0, "#10273e");
  iris.addColorStop(0.65, "#206970");
  iris.addColorStop(1, "#62d6bc");
  ctx.fillStyle = iris;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(37, 11, 12, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.ellipse(37, 10, 5.5, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "white";
  ctx.beginPath();
  ctx.arc(37 - side * 4, 8, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = ink;
  ctx.fill(new Path2D("M15 13 Q29 -4 57 3 L65 2 L60 9 Q35 0 15 13"));
  ctx.fill(new Path2D("M14 -10 Q50 -27 68 -11 Q52 -19 20 -6 Q15 -5 14 -10"));
  ctx.fillStyle = "#ae5d49";
  ctx.fill(new Path2D("M38 26 Q56 24 60 14 Q55 26 38 26"));
  ctx.fill(new Path2D("M5 56 Q8 54 11 56 Q9 56 5 57"));
  const blush = ctx.createRadialGradient(58, 38, 0, 58, 38, 30);
  blush.addColorStop(0, "#f2755845");
  blush.addColorStop(1, "#f2755800");
  ctx.fillStyle = blush;
  ctx.fillRect(27, 7, 62, 62);
  ctx.restore();
}

function face(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#ffb78b";
  ctx.fillRect(0, 0, 2048, 840);
  ctx.translate(1024, 420);
  ctx.scale(2.94, 840 / 296);
  eye(ctx, -1);
  eye(ctx, 1);
  ctx.fillStyle = "#853f3c";
  ctx.fill(new Path2D("M-30 78 Q-7 85 29 76 Q9 86 -13 83 Q-26 82 -30 78"));
  ctx.fillStyle = "#dd8269";
  ctx.fill(new Path2D("M-11 89 Q0 92 11 88 Q2 94 -11 89"));
}

// Local facial relief in millimetres. Each feature fades into the same surface.
function relief(x: number, y: number): number {
  const bump = (cx: number, cy: number, w: number, h: number) =>
    Math.exp(-(((x - cx) / w) ** 2 + ((y - cy) / h) ** 2));
  const bridge = 7 * bump(0, -27, 10, 24);
  const tip = 10 * bump(0, -46, 11, 11) + 3 * bump(9, -52, 6, 6);
  const socket = 4 * bump(36, -10, 24, 14);
  const cheek = 3 * bump(52, -38, 29, 19);
  const lip = 3 * bump(0, -78, 26, 9) + 1.8 * bump(0, -88, 17, 5);
  return bridge + tip + cheek + lip - socket;
}

export function addFace(parent: Bone): void {
  const material = new MeshStandardMaterial({ map: paint(2048, 840, face), roughness: 0.9 });
  const head = contour(
    parent,
    material,
    [
      [-0.148, 0, 0, 0.068],
      [-0.144, 0.025, 0.026, 0.063],
      [-0.135, 0.043, 0.044, 0.054],
      [-0.119, 0.064, 0.068, 0.034],
      [-0.098, 0.084, 0.089, 0.015],
      [-0.092, 0.088, 0.093, 0.012],
      [-0.086, 0.091, 0.096, 0.011],
      [-0.083, 0.093, 0.098, 0.009],
      [-0.08, 0.094, 0.099, 0.009],
      [-0.073, 0.097, 0.102, 0.007],
      [-0.064, 0.101, 0.106, 0.004],
      [-0.06, 0.103, 0.108, 0.003],
      [-0.056, 0.104, 0.109, 0.002],
      [-0.053, 0.105, 0.11, 0.002],
      [-0.05, 0.106, 0.111, 0.001],
      [-0.047, 0.107, 0.112, 0.0006],
      [-0.044, 0.108, 0.113, 0],
      [-0.04, 0.109, 0.114, 0],
      [-0.035, 0.11, 0.115, 0],
      [-0.026, 0.111, 0.116, 0],
      [-0.017, 0.112, 0.117, 0],
      [-0.008, 0.113, 0.118, 0],
      [0.001, 0.114, 0.119, 0],
      [0.014, 0.115, 0.12, 0],
      [0.032, 0.116, 0.121],
      [0.078, 0.114, 0.117],
      [0.121, 0.09, 0.093],
      [0.148, 0, 0],
    ],
    192,
  );
  const vertices = head.geometry.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    const z = vertices.getZ(i);
    if (z > 0) {
      const depth = relief(Math.abs(vertices.getX(i)) * 1000, vertices.getY(i) * 1000);
      vertices.setZ(i, z + depth / 1000);
    }
  }
  head.geometry.computeVertexNormals();
}
