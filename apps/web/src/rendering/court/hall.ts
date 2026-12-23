import { Group, MeshBasicMaterial, MeshStandardMaterial } from "three";

import { box, cylinder, finish, paint, panel } from "./model";

// One repeatable grain and treeline across reloads.
function randomSource(seed: number): () => number {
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

  // Broad shafts of daylight from the high windows.
  ctx.save();
  ctx.transform(1, -0.42, 0, 1, 0, 0);
  const light = ctx.createLinearGradient(-3.1, 0, 3.8, 0);
  light.addColorStop(0, "#fff7c87a");
  light.addColorStop(1, "#fff7c838");
  ctx.fillStyle = light;
  for (let z = -6.2; z < 7; z += 2.5) {
    for (const pane of [0, 1]) {
      const start = z + pane * 1.15;
      ctx.fillRect(-3.1, start, 1.42, 1.1);
      ctx.fillRect(-1.6, start, 4.67, 1.1);
    }
  }
  ctx.restore();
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

function landscape(ctx: CanvasRenderingContext2D): void {
  const rand = randomSource(12);
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, "#76c6ff");
  sky.addColorStop(1, "#fffde6");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 2048, 768);
  for (let i = 0; i < 12; i++) {
    const x = rand() * 2048;
    const y = 160 + rand() * 400;
    ctx.fillStyle = "#fffffae0";
    ctx.beginPath();
    for (let n = 0; n < 16; n++) {
      const t = n / 16;
      const r = (0.25 + 0.75 * Math.sin(Math.PI * t)) * (30 + rand() * 36);
      ctx.moveTo(x + t * 290, y);
      ctx.ellipse(x + t * 290, y - r / 3, r, r * 0.62, 0, 0, 2 * Math.PI);
    }
    ctx.fill();
  }
  for (const [layer, color] of ["#a0d4e4", "#86c2c8", "#679f98"].entries()) {
    ctx.fillStyle = color;
    for (let i = 0; i < 2048; i++) {
      const ridge = Math.sin(i / 270 + layer * 2) * 58 + Math.cos(i / 82) * 14;
      ctx.fillRect(i, 480 + 74 * layer + ridge + rand() * 5, 1, 400);
    }
  }
  foliage(ctx, rand);
}

function leafTone(sun: number): 0 | 1 | 2 {
  if (sun < -25)
    return 2;
  return sun < 4 ? 1 : 0;
}

function foliage(ctx: CanvasRenderingContext2D, rand: () => number): void {
  // Paint back-to-front clusters with flecks of sun on their upper edges.
  const greens = [
    ["#a9cd8a", "#cfe699", "#f0f8b3"],
    ["#79b78b", "#acd983", "#e0f095"],
    ["#509f86", "#85c379", "#b9de78"],
    ["#388882", "#5dac78", "#97cf82"],
  ] as const;
  for (const [layer, palette] of greens.entries()) {
    for (let x = 0; x < 2150; x += 38) {
      const y = 663 + layer * 50 + Math.sin(x / 240 + 1) * 58 + Math.sin(x / 54) * 22 + rand() * 30;
      for (let i = 0; i < 80; i++) {
        const dx = (rand() - 0.5) * 125;
        const dy = (rand() - 0.5) * 92 + dx * dx * 0.01;
        const sun = dy + dx * 0.3 + rand() * 34;
        ctx.fillStyle = palette[leafTone(sun)];
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, 3 + rand() * 15, 2 + rand() * 10, rand() - 0.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }
  const glow = ctx.createLinearGradient(0, 460, 0, 768);
  glow.addColorStop(0, "#f9ffff10");
  glow.addColorStop(1, "#e5fff74d");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 2048, 768);
}

function wall(span: number, glass: MeshBasicMaterial): Group {
  const group = new Group();
  const timber = finish(0xd79c65);
  const sill = finish(0xffe5b7);
  const teal = finish(0x3e9da4);
  const frame = finish(0x44737d);
  panel(group, glass, span + 0.26, 3.6, [0, 2.65, -0.12]);
  box(group, finish(0x1f5866), [span, 0.9, 0.1], [0, 0.45, -0.05]);
  for (let i = 0; i < span; i++) {
    box(group, teal, [0.994, 0.73, 0.045], [i - span / 2 + 0.5, 0.46, 0.01], 0.012);
  }
  box(group, timber, [span, 0.09, 0.155], [0, 0.85, 0.012]);
  box(group, sill, [span, 0.035, 0.21], [0, 0.91, 0.02]);
  for (let i = 0; i <= 8; i++) {
    const x = (i / 8 - 0.5) * span;
    if (i % 2 === 0)
      box(group, timber, [0.14, 4.6, 0.16], [x, 2.3, 0.01], 0.008);
    else
      box(group, frame, [0.04, 3.6, 0.04], [x, 2.65, -0.05]);
  }
  box(group, timber, [span, 0.24, 0.28], [0, 4.42, 0]);
  for (const y of [1.73, 3.58])
    box(group, frame, [span, 0.045, 0.04], [0, y, -0.05]);
  return group;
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
  group.traverse((part) => part.castShadow = false);
  return group;
}

export function createHall(): Group {
  const hall = new Group();
  const maple = new MeshStandardMaterial({ map: paint(2048, 2560, floorMap), roughness: 0.52 });
  panel(hall, maple, 8, 10, [0, 0, 0]).rotation.x = -Math.PI / 2;
  const glass = new MeshBasicMaterial({ map: paint(2048, 768, landscape) });
  for (const [i, span] of [8, 10].entries()) {
    const section = wall(span, glass);
    for (const side of [-1, 1]) {
      const copy = section.clone();
      copy.rotation.y = Math.PI * i / 2 + (side < 0 ? Math.PI : 0);
      copy.translateZ(i === 0 ? -5 : -4);
      hall.add(copy);
    }
  }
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
