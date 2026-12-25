import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type Group,
} from "three";

import { Batch } from "./batch";
import { randomSource } from "./hall";
import { water } from "./lake";

const turn = Math.PI * 2;

// Keep both palettes on the same vertices so the snow follows every branch.
class SeasonalGeometry extends BufferGeometry {
  private positions: number[] = [];
  private summer: number[] = [];
  private winter: number[] = [];
  private faces: number[] = [];

  vertex(point: Vector3, summer: Color, snow: Color): number {
    this.positions.push(point.x, point.y, point.z);
    this.summer.push(summer.r, summer.g, summer.b);
    this.winter.push(snow.r, snow.g, snow.b);
    return this.positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.faces.push(a, b, c);
  }

  finish(): this {
    this.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    this.setAttribute("summer", new Float32BufferAttribute(this.summer, 3));
    this.setAttribute("winter", new Float32BufferAttribute(this.winter, 3));
    this.setIndex(this.faces);
    this.freeze(false);
    return this;
  }

  freeze(snow: boolean): void {
    this.setAttribute("color", this.getAttribute(snow ? "winter" : "summer"));
  }
}

// Overlapping skirts with uneven, drooping tips give the firs a broken silhouette.
function fir(): SeasonalGeometry {
  const tree = new SeasonalGeometry();
  const random = randomSource(58);
  for (let tier = 0; tier < 8; tier++) {
    const t = tier / 8;
    const dark = new Color(0x103036).lerp(new Color(0x317569), t * 0.52);
    const green = new Color(0x185757).lerp(new Color(0x448960), t * 0.52);
    const top = tree.vertex(new Vector3(0, 0.385 + 0.70 * t, 0), green, new Color(0xc3deed));
    const edges = 18;
    for (let i = 0; i < edges; i++) {
      const a = i / edges * turn + tier;
      const tip = i % 2 === 0;
      const r = (0.245 - 0.203 * t) * (tip ? 1 : 0.48) * (0.63 + random() * 0.57);
      const y = 0.02 + t * 0.87 + (tip ? -0.026 : 0.032) + 0.084 * random();
      const p = new Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
      const light = (tip ? 0.21 : 0.015) + random() * 0.19;
      tree.vertex(
        p,
        dark.clone().lerp(green, light),
        new Color(0x1e3843).lerp(new Color(0xe4f6fb), light),
      );
      tree.triangle(top, top + 1 + i, top + 1 + (i + 1) % edges);
    }
  }
  return tree.finish();
}

function shoreRadius(angle: number): number {
  return 30.8 + 1.4 * Math.sin(angle * 7) + 0.56 * Math.cos(angle * 13);
}

function forest(scene: Group, material: MeshBasicMaterial): SeasonalGeometry {
  const random = randomSource(501);
  const pines = new Batch();
  const tree = fir();
  for (let i = 0; i < 610; i++) {
    const a = turn * i / 610;
    const shore = shoreRadius(a);
    const r = shore + random() * 3.5;
    const h = (0.65 + random() * 2.16) * (0.92 + Math.cos(a * 15) * 0.21 + Math.sin(a * 29) * 0.12);
    const width = h * (0.7 + random() * 0.65);
    const rotation = new Matrix4()
      .makeRotationY(a * 59)
      .setPosition(r * Math.cos(a), water + 0.12, r * Math.sin(a));
    pines.add(random() < 0.5 ? 0xc1dbdf : 0xffffff, [width, h, width], [0, 0, 0], rotation);
  }
  scene.add(pines.mesh(tree, material));
  return tree;
}

// A continuous beach slopes up behind the waterline. Snow sits on the dry
// shelf while the lowest strip stays darker where it meets the lake.
function beach(): SeasonalGeometry {
  const shape = new SeasonalGeometry();
  const segments = 512;
  const wet = new Color(0x484742);
  const sand = new Color(0xb69b70);
  const ice = new Color(0xa6bdcc);
  const moss = new Color(0x326050);
  const frost = new Color(0xe4f0f8);
  for (let i = 0; i <= segments; i++) {
    const a = turn * i / segments;
    const d = shoreRadius(a);
    const edge = 1.33 + 0.29 * Math.sin(a * 41) + 0.14 * Math.sin(a * 113);
    const rise = 0.24 + 0.08 * Math.sin(a * 33);
    const point = (r: number, h: number): Vector3 =>
      new Vector3(Math.cos(a) * r, water + h, Math.sin(a) * r);
    const start = shape.vertex(point(d - edge - 0.18, -0.09), wet, wet);
    shape.vertex(point(d - edge + 0.16, 0.07), sand, ice);
    shape.vertex(point(d - 0.56, rise), moss, frost);
    shape.vertex(point(d + 3.6, 0.15), moss, frost);
    if (i === 0)
      continue;
    for (let j = start; j < start + 3; j++) {
      shape.triangle(j - 4, j, j + 1);
      shape.triangle(j - 4, j + 1, j - 3);
    }
  }
  return shape.finish();
}

// Flatten the pebbles towards the water and leave the wet sides exposed in snow.
function pebble(): SeasonalGeometry {
  const rock = new SeasonalGeometry();
  const rings = 4;
  const segments = 10;
  const dark = new Color(0x37484e);
  const light = new Color(0xb7af98);
  const snow = new Color(0xeeffff);
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    for (let j = 0; j < segments; j++) {
      const a = turn * j / segments;
      const r = Math.sqrt(1 - t * t) * (1 + 0.12 * Math.cos(3 * a));
      const p = new Vector3(
        r * Math.cos(a),
        t - 0.1 + 0.19 * t * r * Math.sin(a),
        r * Math.sin(a) + t * 0.23,
      );
      const tint = dark.clone().lerp(light, t * t);
      const v = rock.vertex(p, tint, tint.clone().lerp(snow, Math.max(0, 2 * t - 1)));
      if (i === 0)
        continue;
      const next = j + 1 === segments ? v - j : v + 1;
      rock.triangle(v - segments, next - segments, v);
      if (i < rings)
        rock.triangle(v, next, next - segments);
    }
  }
  return rock.finish();
}

function shoreline(scene: Group, material: MeshBasicMaterial): SeasonalGeometry[] {
  const random = randomSource(63);
  const brush = canopy(38, 0.044);
  const sand = beach();
  const rock = pebble();
  const stones = new Batch();
  // Cull the far shore in sections and share one leaf mesh across them.
  for (let sector = 0; sector < 8; sector++) {
    const bushes = new Batch();
    for (let i = 0; i < 60; i++) {
      const a = turn * (sector + (i + random()) / 60) / 8;
      const d = shoreRadius(a);
      const anchor = new Matrix4()
        .makeRotationY(-a)
        .setPosition(d * Math.cos(a), water, d * Math.sin(a));
      const size = 0.12 + 0.35 * Math.pow(random(), 2);
      stones.add(
        random() < 0.5 ? 0xdee7f5 : 0xffffff,
        [size, size * 0.73, size * 1.35],
        [-0.89 - random() * 0.72, 0, 0],
        anchor,
      );
      const growth = 0.36 + 0.2 * Math.sin(a * 24) + 0.12 * Math.sin(a * 55) + random() * 0.22;
      bushes.add(
        i % 3 === 0 ? 0xcad3e6 : 0xe3f0f5,
        [growth, growth * 0.81, growth * 1.16],
        [-0.09, 0.24, 0],
        anchor,
      );
      if (random() < 0.7) {
        const small = growth * (0.39 + 0.42 * random());
        bushes.add(0xffffff, [small, small * 0.77, small * 1.14], [-0.52, 0.21, 0.2], anchor);
      }
    }
    const patch = bushes.mesh(brush, material);
    patch.name = "Shore shrubs";
    scene.add(patch);
  }
  scene.add(new Mesh(sand, material), stones.mesh(rock, material));
  return [sand, brush, rock];
}

function leafVertex(shape: SeasonalGeometry, p: Vector3, variation: number): number {
  const t = Math.min(1, Math.max(0, 0.31 + 0.52 * p.y - 0.16 * p.x + variation));
  const color = new Color(0x165553).lerp(new Color(0x53a15b), Math.pow(t, 1.9));
  color.lerp(new Color(0xd3ee72), Math.pow(t, 4));
  const frost = new Color(0x224650).lerp(new Color(0xf6fcff), Math.min(1, t * 1.52));
  return shape.vertex(p, color, frost);
}

// Break up the edge of each clump with overlapping sprays of leaves. Shade
// whole sprays together so the silhouette stays readable from across the room.
function canopy(sprays = 94, verticalStep = 0.018): SeasonalGeometry {
  const shape = new SeasonalGeometry();
  const random = randomSource(763);
  const hull = new IcosahedronGeometry(0.93, 1);
  const position = hull.getAttribute("position");
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    p.multiplyScalar(1 + 0.12 * Math.sin(p.x * 7 + p.y * 5) * Math.cos(p.z * 8));
    leafVertex(shape, p, -0.08);
    if (i % 3 === 2)
      shape.triangle(i - 2, i - 1, i);
  }
  hull.dispose();
  for (let i = 0; i < sprays; i++) {
    const a = i * 2.4;
    const y = 1 - i * verticalStep;
    const r = Math.sqrt(1 - y * y) * (0.84 + 0.14 * random());
    const centre = new Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    const width = 0.072 + 0.097 * random();
    const u = new Vector3(Math.cos(a), random() - 0.5, -Math.sin(a)).multiplyScalar(width);
    const v = new Vector3(Math.sin(a), 0.12 + random() * 0.78, Math.cos(a)).multiplyScalar(width);
    const shade = random() * 0.32 - 0.155;
    const base = leafVertex(shape, centre.clone().sub(v), shade - 0.12);
    leafVertex(shape, centre.clone().add(u), shade);
    leafVertex(shape, centre.clone().add(v).addScaledVector(u, 0.48), shade + 0.05);
    leafVertex(shape, centre.clone().add(v).addScaledVector(u, -0.48), shade + 0.06);
    leafVertex(shape, centre.clone().sub(u), shade);
    shape.triangle(base, base + 1, base + 2);
    shape.triangle(base, base + 2, base + 3);
    shape.triangle(base, base + 3, base + 4);
  }
  return shape.finish();
}

function fillCanopy(
  shrubs: Batch,
  random: () => number,
  x: number,
  z: number,
  height: number,
): void {
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4;
    const shrub = i > 10;
    const d = shrub ? random() * 1.64 : random() * 1.24;
    const y = shrub ? random() * 0.54 - 0.19 : height - 0.72 - d * 0.45 + random() * 0.6;
    const size = (shrub ? 0.2 : 0.56) + random() * 0.36;
    const anchor = new Matrix4()
      .makeRotationY(a)
      .setPosition(x + Math.sin(a) * d, y, z + Math.cos(a) * d);
    shrubs.add(
      random() < 0.5 ? 0xe4f6ff : 0xfffbef,
      [size, size * (0.62 + random() * 0.46), size * 0.91],
      [0, 0, 0],
      anchor,
    );
  }
}

export function plantValley(scene: Group): (sky: number, snow: boolean) => void {
  const leaves = new MeshBasicMaterial({ side: DoubleSide, vertexColors: true });
  const shape = canopy();
  const seasonal = [shape, forest(scene, leaves), ...shoreline(scene, leaves)];
  const random = randomSource(512);
  const stone = new Batch();
  const bark = new Batch();
  for (const [x, z, height] of [
    [-7.3, 2.2, 4.2],
    [-9.2, 4.3, 4],
    [-8.3, -5.7, 4.0],
    [-6.3, -7.2, 4.6],
    [-3.4, -8.7, 4.8],
    [3.6, -7.6, 5.3],
    [6.3, -8.6, 4],
    [8, -1.2, 4.8],
    [7, 4, 5.3],
    [4, 7.8, 5.6],
    [-1.4, 8.5, 4.5],
    [-6.6, 6.6, 5],
  ] as const) {
    stone.add(0x53756b, [2.36, 1.3, 2.19], [x, water - 0.12, z]);
    // Cull each island independently in both the gameplay and reflection cameras.
    const shrubs = new Batch();
    plantTree(bark, shrubs, x, z, height);
    fillCanopy(shrubs, random, x, z, height);
    scene.add(shrubs.mesh(shape, leaves));
  }
  const trunk = new CylinderGeometry(0.35, 1, 1, 9);
  scene.add(
    stone.mesh(new IcosahedronGeometry(1, 1), new MeshLambertMaterial()),
    bark.mesh(trunk, new MeshLambertMaterial()),
  );
  return (sky, snow) => {
    leaves.color.setHex(sky);
    for (const geometry of seasonal)
      geometry.freeze(snow);
  };
}

function plantTree(bark: Batch, shrubs: Batch, x: number, z: number, height: number): void {
  const up = new Vector3(0, 1, 0);
  function stem(from: Vector3, to: Vector3, radius: number): void {
    const axis = to.clone().sub(from);
    const length = axis.length();
    const transform = new Matrix4().makeRotationFromQuaternion(
      new Quaternion().setFromUnitVectors(up, axis.normalize()),
    );
    transform.setPosition(from.clone().lerp(to, 0.5));
    bark.add(0x653f33, [radius, length, radius], [0, 0, 0], transform);
  }
  const base = new Vector3(x, -0.75, z);
  const crown = new Vector3(x + 0.32 * Math.sin(x), height - 0.64, z + 0.26 * Math.cos(z));
  stem(base, crown, 0.18);
  for (let i = 0; i < 6; i++) {
    const a = 2.4 * i + height;
    const start = base.clone().lerp(crown, 0.51 + 0.052 * i);
    const joint = start.clone().add(new Vector3(0.6 * Math.cos(a), 0.48, 0.6 * Math.sin(a)));
    stem(start, joint, 0.075);
    for (const side of [-1, 1]) {
      const ray = a + side * 0.68;
      const tip = joint
        .clone()
        .add(new Vector3(0.5 * Math.cos(ray), 0.54 + side * 0.14, 0.5 * Math.sin(ray)));
      stem(joint, tip, 0.041);
      const size = 0.43 + 0.09 * Math.sin(ray * 4);
      const anchor = new Matrix4().makeRotationY(ray).setPosition(tip);
      shrubs.add(0xcbe1d8, [size, size * 0.77, size * 1.35], [0, 0, 0], anchor);
    }
  }
}
