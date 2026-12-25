import { TABLE } from "@table-tennis/game";
import {
  BoxGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
} from "three";

import { box, cylinder, finish, paint, panel } from "./model";

const { width, length, height, netHeight } = TABLE;
const navy = 0x182b48;
const orange = 0xff7536;
const white = 0xfffdf1;

function addTop(table: Group): void {
  const deck = box(
    table,
    finish(0x0d56ac, 0.86),
    [width, TABLE.thickness, length],
    [0, height - TABLE.thickness / 2, 0],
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
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 0.02;
    ctx.strokeRect(0.01, 0.01, width - 0.02, length - 0.02);
    ctx.fillStyle = "#ffffff";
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
  const postX = width / 2 + TABLE.netOverhang - TABLE.postRadius;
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
  const mesh = new Mesh(new PlaneGeometry(postX * 2, netHeight, 72, 10), fabric);
  mesh.name = "Net";
  mesh.position.y = height + netHeight / 2;
  mesh.receiveShadow = true;
  const band = new Mesh(new BoxGeometry((postX - TABLE.postRadius) * 2, 0.016, 0.006, 72), tape);
  band.name = "Net tape";
  band.position.y = top - 0.008;
  band.castShadow = true;
  band.receiveShadow = true;
  assembly.add(mesh, band);
  box(assembly, clamp, [postX * 2, 0.004, 0.003], [0, height + 0.003, 0]);
  const post = new Group();
  box(post, clamp, [0.204, 0.034, 0.055], [-0.08, -0.038, 0], 0.006);
  box(post, clamp, [0.035, 0.069, 0.055], [-0.133, -0.02, 0], 0.005);
  const cap = 0.017;
  const shaft = netHeight - cap;
  cylinder(post, clamp, TABLE.postRadius, shaft + 0.027, [0, (shaft - 0.027) / 2, 0]);
  cylinder(post, finish(orange), TABLE.postRadius, cap, [0, shaft + cap / 2, 0]);
  box(post, tape, [0.012, netHeight, 0.005], [-0.019, netHeight / 2, 0]);
  for (const side of [-1, 1]) {
    const copy = post.clone();
    copy.position.set(side * postX, height, 0);
    copy.rotation.y = side < 0 ? Math.PI : 0;
    assembly.add(copy);
  }
  return assembly;
}

export function createTableParts(): Group {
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

// The four legs and two net posts are clones. Submit each shared piece once
// and keep the original transforms, materials and shadow flags. The moving
// net and tape each have unique geometry, so they remain ordinary meshes.
export function createTable(): Group {
  const table = createTableParts();
  table.updateMatrixWorld();
  const copies = new Map<Mesh["geometry"], Mesh[]>();
  table.traverse((part) => {
    if (!(part instanceof Mesh))
      return;
    const siblings = copies.get(part.geometry);
    if (siblings)
      siblings.push(part);
    else
      copies.set(part.geometry, [part]);
  });
  for (const parts of copies.values()) {
    const source = parts[0];
    if (!source || parts.length < 2 || parts.some((part) => part.material !== source.material))
      continue;
    const mesh = new InstancedMesh(source.geometry, source.material, parts.length);
    mesh.name = source.name;
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    parts.forEach((part, i) => {
      mesh.setMatrixAt(i, part.matrixWorld);
      part.removeFromParent();
    });
    table.add(mesh);
  }
  return table;
}
