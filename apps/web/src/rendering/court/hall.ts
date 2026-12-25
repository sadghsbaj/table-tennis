import { BoxGeometry, Group, MeshBasicMaterial, MeshStandardMaterial, Object3D } from "three";

import { Batch } from "./batch";
import { box, cylinder, finish, paint, panel } from "./model";

export function randomSource(seed: number): () => number {
  let state = seed;
  return () => {
    state = Math.imul(1664525, state) + 1013904223 >>> 0;
    return state / 4294967296;
  };
}

function shadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  fade.addColorStop(0, color);
  fade.addColorStop(1, "transparent");
  ctx.fillStyle = fade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function planks(ctx: CanvasRenderingContext2D): void {
  const rand = randomSource(91);
  ctx.fillStyle = "#b27a4e";
  ctx.fillRect(0, 0, 2048, 2560);
  for (let x = 0; x < 2048; x += 32) {
    for (let y = -Math.floor(rand() * 310); y < 2560; y += 310) {
      ctx.fillStyle = `hsl(${30 + rand() * 6} 69% ${68 + rand() * 9}%)`;
      ctx.fillRect(x, y, 31.3, 309);
      for (let i = 0; i < 20; i++) {
        ctx.fillStyle = rand() < 0.5 ? "#aa663011" : "#fffbd520";
        ctx.fillRect(x + rand() * 30, y + rand() * 180, 0.5 + rand() * 1.5, 15 + rand() * 110);
      }
    }
  }
}

function floorMap(ctx: CanvasRenderingContext2D): void {
  planks(ctx);
  // One metre is 256 texels. Keep the warm-up court clear around the table.
  ctx.translate(1024, 1280);
  ctx.scale(256, 256);
  ctx.strokeStyle = "#fff8df";
  ctx.lineWidth = 0.045;
  ctx.strokeRect(-2.2, -3.2, 4.4, 6.4);
  ctx.strokeStyle = "#e27b36";
  ctx.strokeRect(-2.37, -3.37, 4.74, 6.74);
  ctx.fillStyle = "#fff8df";
  ctx.fillRect(-3.92, -0.02, 1.72, 0.04);
  ctx.fillRect(2.2, -0.02, 1.72, 0.04);

  shadow(ctx, -3.56, 0.65, 0.69, 1.68, "#46251c84");
  shadow(ctx, 3.56, -0.65, 0.69, 1.68, "#46251c84");
  shadow(ctx, 0, 0, 1.65, 2.25, "#5d331c70");
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      shadow(ctx, side * 0.58, end * 0.97, 0.19, 0.19, "#321918b0");
    }
  }
  for (const span of [4, 5]) {
    const edge = ctx.createLinearGradient(-span, 0, span, 0);
    edge.addColorStop(0, "#30263585");
    edge.addColorStop(0.055, "transparent");
    edge.addColorStop(0.945, "transparent");
    edge.addColorStop(1, "#30263585");
    ctx.fillStyle = edge;
    ctx.fillRect(-span, -5, span * 2, 10);
    ctx.rotate(Math.PI / 2);
  }
}

type Dimensions = [number, number, number];
type Beam = (color: number, size: Dimensions, center: Dimensions) => void;

function windows(span: number, beam: Beam): void {
  const oak = 0xc98a55;
  const maple = 0xffce8a;
  const frame = 0x25445a;
  // Recess glazing behind a deep sill. Leave the middle bay clear at eye level.
  beam(frame, [span, 0.68, 0.16], [0, 0.34, -0.05]);
  beam(0x1d3946, [span, 0.09, 0.18], [0, 0.045, -0.03]);
  for (let i = 0; i < span; i++) {
    const x = i - span / 2 + 0.5;
    beam(0x347d85, [0.992, 0.48, 0.08], [x, 0.34, 0.035]);
    beam(0x54a2a3, [0.992, 0.012, 0.08], [x, 0.585, 0.035]);
  }
  beam(oak, [span - 1.22, 0.076, 0.26], [0, 0.67, -0.01]);
  beam(maple, [span - 1.22, 0.028, 0.29], [0, 0.722, 0]);
  beam(frame, [span, 0.064, 0.12], [0, 0.766, -0.058]);
  beam(frame, [span, 0.072, 0.12], [0, 2.45, -0.058]);
  beam(frame, [span, 0.045, 0.09], [0, 3.84, -0.058]);
  beam(oak, [span, 0.28, 0.31], [0, 4.36, 0]);
  for (const side of [-1, 1]) {
    const x = side * span / 6;
    beam(frame, [0.22, 3.48, 0.12], [x, 2.5, -0.058]);
    beam(oak, [0.156, 4.3, 0.24], [x, 2.15, 0.04]);
    beam(maple, [0.024, 4.3, 0.25], [x + side * 0.058, 2.15, 0.04]);
    beam(frame, [0.174, 0.16, 0.26], [x, 0.08, 0.04]);
    beam(0x779095, [0.132, 0.016, 0.27], [x, 0.126, 0.04]);
    // Flush intake grilles below the two side bays.
    const vent = 1.56 * x;
    beam(frame, [0.52, 0.18, 0.014], [vent, 0.33, 0.08]);
    for (let n = 0; n < 4; n++)
      beam(0x679199, [0.47, 0.016, 0.02], [vent, 0.27 + n * 0.04, 0.085]);
    beam(frame, [0.045, 3.48, 0.09], [2 * x, 2.5, -0.058]);
    beam(frame, [0.045, 1.39, 0.09], [x * 1.5, 3.145, -0.058]);
    // Slatted acoustic panels wrap the corners.
    const end = side * (span / 2 - 0.31);
    beam(0x3c2a2a, [0.62, 4.4, 0.18], [end, 2.2, 0.005]);
    for (let i = -3; i <= 3; i++)
      beam(oak, [0.056, 4.3, 0.03], [end + i * 0.088, 2.15, 0.092]);
    beam(frame, [0.044, 3.5, 0.14], [end - side * 0.32, 2.5, -0.045]);
    beam(frame, [0.62, 0.12, 0.29], [end, 0.06, 0.03]);
  }
}

function addWalls(hall: Group): void {
  const glass = new MeshBasicMaterial({
    map: paint(256, 512, (ctx) => {
      const shine = ctx.createLinearGradient(0, 0, 0, 512);
      shine.addColorStop(0, "#85b9eb89");
      shine.addColorStop(0.65, "#d4ffff08");
      shine.addColorStop(1, "#e5ffff32");
      ctx.fillStyle = shine;
      ctx.fillRect(0, 0, 256, 512);
      ctx.transform(1, 0, -0.48, 1, 0, 0);
      ctx.fillStyle = "#ffffff12";
      for (const x of [88, 368]) {
        ctx.fillRect(x, 0, 29, 512);
        ctx.fillRect(x + 35, 0, 6, 512);
      }
    }),
    transparent: true,
    depthWrite: false,
  });
  const walls = new Batch();
  for (let i = 0; i < 4; i++) {
    const span = i % 2 === 0 ? 8 : 10;
    const wall = new Object3D();
    wall.rotation.y = i * Math.PI / 2;
    wall.translateZ(span === 8 ? -5 : -4);
    wall.updateMatrix();
    windows(span, (color, size, center) => walls.add(color, size, center, wall.matrix));
    const pane = panel(hall, glass, span, 3.48, [0, 2.5, 0]);
    pane.rotation.copy(wall.rotation);
    pane.translateZ(span === 8 ? -5.095 : -4.095);
  }
  const beams = walls.mesh(new BoxGeometry(), finish(0xffffff));
  beams.castShadow = true;
  beams.receiveShadow = true;
  hall.add(beams);
}

function bench(): Group {
  const group = new Group();
  const steel = finish(0x324760);
  const slat = finish(0xffbd76);
  for (const side of [-1, 1]) {
    box(group, steel, [0.065, 0.39, 0.34], [side * 0.84, 0.195, 0], 0.015);
    box(group, slat, [2.16, 0.058, 0.183], [0, 0.412, side * 0.1], 0.012);
  }
  const towel = finish(0xfffcf4);
  box(group, towel, [0.35, 0.034, 0.31], [-0.38, 0.456, 0.05], 0.015);
  box(group, towel, [0.35, 0.245, 0.026], [-0.38, 0.347, 0.207], 0.012);
  box(group, finish(0x20a2bd), [0.35, 0.027, 0.002], [-0.38, 0.275, 0.221]);
  cylinder(group, finish(0xf47832), 0.047, 0.23, [-0.72, 0.556, 0.015]);
  cylinder(group, towel, 0.048, 0.04, [-0.72, 0.677, 0.015]);
  cylinder(group, finish(0x20364c), 0.021, 0.028, [-0.72, 0.711, 0.015]);
  return group;
}

function roof(): Group {
  const group = new Group();
  const timber = finish(0xd79c65);
  const ceiling = panel(group, finish(0xfff0d7), 8.3, 10.3, [0, 4.52, 0]);
  ceiling.rotation.x = Math.PI / 2;
  for (const z of [-2.5, 0, 2.5])
    box(group, timber, [8, 0.24, 0.16], [0, 4.4, z]);
  for (const x of [-3, -1, 1, 3])
    box(group, timber, [0.075, 0.09, 10], [x, 4.47, 0]);
  const lamps = new Batch();
  for (const z of [-2.5, 0, 2.5]) {
    for (const x of [-2, 2]) {
      lamps.add(0x25445a, [1.78, 0.065, 0.17], [x, 4.25, z]);
      lamps.add(0xfff9df, [1.7, 0.03, 0.14], [x, 4.21, z]);
    }
  }
  group.add(lamps.mesh(new BoxGeometry(), new MeshBasicMaterial()));
  group.traverse((part) => part.castShadow = false);
  ceiling.castShadow = true;
  return group;
}

export function createHall(): Group {
  const hall = new Group();
  const maple = new MeshStandardMaterial({ map: paint(2048, 2560, floorMap), roughness: 0.52 });
  panel(hall, maple, 8, 10, [0, 0, 0]).rotation.x = -Math.PI / 2;
  addWalls(hall);
  hall.add(roof());
  const seat = bench();
  seat.position.set(-3.56, 0, 0.65);
  seat.rotation.y = Math.PI / 2;
  hall.add(seat);
  const other = seat.clone();
  other.position.set(3.56, 0, -0.65);
  other.rotation.y = -Math.PI / 2;
  hall.add(other);
  return hall;
}
