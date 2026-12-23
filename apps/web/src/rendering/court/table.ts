import { TABLE } from "@table-tennis/game";
import { DoubleSide, Group, MeshStandardMaterial, RepeatWrapping } from "three";

import { box, cylinder, finish, paint, panel } from "./model";

const { width, length, height, netHeight } = TABLE;
const navy = 0x182b48;
const orange = 0xff7536;
const white = 0xfffdf1;

function addTop(table: Group): void {
  const deck = box(
    table,
    finish(0x0d56ac, 0.86),
    [width, 0.032, length],
    [0, height - 0.016, 0],
    0.005,
  );
  deck.name = "Playing surface";
  // Paint all markings on one mipmapped surface so the narrow doubles
  // line stays continuous when viewed at a grazing angle.
  const map = paint(1024, 1840, (ctx) => {
    ctx.scale(1024 / width, 1840 / length);
    const blue = ctx.createLinearGradient(0, 0, width, length * 0.32);
    blue.addColorStop(0, "#287bc3");
    blue.addColorStop(0.55, "#0b59ae");
    blue.addColorStop(1, "#0e45a2");
    ctx.fillStyle = blue;
    ctx.fillRect(0, 0, width, length);
    ctx.strokeStyle = "#fffdf1";
    ctx.lineWidth = 0.02;
    ctx.strokeRect(0.01, 0.01, width - 0.02, length - 0.02);
    ctx.fillStyle = "#fffdf1";
    ctx.fillRect(width / 2 - 0.0015, 0, 0.003, length);
    const shade = ctx.createLinearGradient(0, length / 2 - 0.07, 0, length / 2 + 0.04);
    shade.addColorStop(0, "transparent");
    shade.addColorStop(0.6, "#071c4766");
    shade.addColorStop(1, "transparent");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, length);
  });
  const lacquer = new MeshStandardMaterial({ map, roughness: 0.8 });
  panel(table, lacquer, width, length, [0, height + 0.0002, 0]).rotation.x = -Math.PI / 2;
}

function apron(): Group {
  const frame = new Group();
  const trim = finish(orange);
  box(
    frame,
    finish(navy),
    [width - 0.018, 0.09, length - 0.018],
    [0, height - 0.077, 0],
    0.009,
  ).name = "Apron";
  box(frame, trim, [width - 0.012, 0.008, length - 0.012], [0, height - 0.036, 0], 0.003);

  const map = paint(1024, 128, (ctx) => {
    ctx.fillStyle = "#ff7738";
    ctx.transform(1, 0, -0.35, 1, 40, 0);
    for (let i = 0; i < 3; i++)
      ctx.fillRect(i * 46, 22, 32, 84);
    ctx.fillStyle = "#fffdf1";
    ctx.font = "900 96px sans-serif";
    ctx.fillText("RALLY", 170, 100);
    ctx.font = "600 58px monospace";
    ctx.fillText("T T – 0 1", 620, 92);
  });
  const badge = new MeshStandardMaterial({ map, transparent: true });
  for (const side of [-1, 1]) {
    const end = panel(frame, badge, 0.42, 0.0525, [0, height - 0.079, side * (length / 2 - 0.008)]);
    end.rotation.y = side < 0 ? Math.PI : 0;
    for (const half of [-1, 1]) {
      const rail = panel(
        frame,
        badge,
        0.42,
        0.0525,
        [side * (width / 2 - 0.008), height - 0.079, half * 0.71],
      );
      rail.rotation.y = side * Math.PI / 2;
    }
  }
  return frame;
}

function stand(): Group {
  const support = new Group();
  const steel = finish(0x284465, 0.38);
  const rubber = finish(0x152338);
  const accent = finish(orange);
  const silver = finish(0x9aafbe, 0.35);
  box(support, steel, [1.18, 0.065, 0.074], [0, 0.22, 0], 0.006);
  const leg = new Group();
  box(leg, steel, [0.083, 0.59, 0.095], [0, 0.365, 0], 0.009).name = "Upright";
  box(leg, rubber, [0.089, 0.104, 0.101], [0, 0.106, 0], 0.007);
  box(leg, accent, [0.09, 0.018, 0.102], [0, 0.158, 0], 0.004);
  cylinder(leg, silver, 0.021, 0.042, [0, 0.045, 0]);
  cylinder(leg, rubber, 0.065, 0.032, [0, 0.016, 0]);
  box(leg, rubber, [0.11, 0.086, 0.18], [0, 0.606, 0], 0.006);

  // Fit the brace between the bolt centres in the leg's local YZ plane.
  const lowerY = 0.31;
  const upperY = height - 0.162;
  const upperZ = -0.41;
  const rise = upperY - lowerY;
  box(leg, rubber, [0.076, 0.084, 0.112], [0, upperY + 0.006, upperZ], 0.006).name = "Brace mount";
  const brace = box(
    leg,
    steel,
    [0.045, Math.hypot(rise, upperZ), 0.05],
    [0, lowerY + rise / 2, upperZ / 2],
    0.005,
  );
  brace.name = "Brace";
  brace.rotation.x = Math.atan2(upperZ, rise);
  for (const face of [-1, 1]) {
    cylinder(leg, silver, 0.014, 0.005, [face * 0.055, 0.598, 0]).rotation.z = Math.PI / 2;
    cylinder(leg, silver, 0.011, 0.005, [face * 0.042, lowerY, 0]).rotation.z = Math.PI / 2;
    cylinder(leg, silver, 0.011, 0.005, [face * 0.038, upperY, upperZ]).rotation.z = Math.PI / 2;
  }
  for (const side of [-1, 1]) {
    const copy = leg.clone();
    copy.position.x = side * 0.58;
    support.add(copy);
  }
  return support;
}

function net(): Group {
  const assembly = new Group();
  const postX = width / 2 + 0.1525;
  const top = height + netHeight;
  const tape = finish(white);
  const clamp = finish(navy);
  const cord = paint(64, 64, (ctx) => {
    ctx.fillStyle = "#0e1e35";
    ctx.fillRect(0, 0, 64, 9);
    ctx.fillRect(0, 9, 9, 55);
  });
  cord.wrapS = cord.wrapT = RepeatWrapping;
  cord.repeat.set(168, 14);
  const fabric = new MeshStandardMaterial({
    map: cord,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
  });
  panel(assembly, fabric, postX * 2, netHeight, [0, height + netHeight / 2, 0]).name = "Net";
  box(assembly, tape, [postX * 2, 0.016, 0.006], [0, top - 0.008, 0], 0.002);
  box(assembly, clamp, [postX * 2, 0.004, 0.003], [0, height + 0.003, 0]);
  const post = new Group();
  box(post, clamp, [0.204, 0.034, 0.055], [-0.08, -0.038, 0], 0.006);
  box(post, clamp, [0.035, 0.069, 0.055], [-0.133, -0.02, 0], 0.005);
  cylinder(post, clamp, 0.014, netHeight + 0.027, [0, netHeight / 2 - 0.0135, 0]);
  cylinder(post, finish(orange), 0.016, 0.017, [0, netHeight + 0.002, 0]);
  box(post, tape, [0.012, netHeight, 0.005], [-0.019, netHeight / 2, 0]);
  for (const side of [-1, 1]) {
    const copy = post.clone();
    copy.position.set(side * postX, height, 0);
    copy.rotation.y = side < 0 ? Math.PI : 0;
    assembly.add(copy);
  }
  return assembly;
}

export function createTable(): Group {
  const table = new Group();
  addTop(table);
  table.add(apron(), net());
  const support = stand();
  for (const side of [-1, 1]) {
    const copy = support.clone();
    copy.position.z = side * 0.97;
    copy.rotation.y = side < 0 ? Math.PI : 0;
    table.add(copy);
  }
  return table;
}
