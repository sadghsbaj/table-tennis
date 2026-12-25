import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Group,
} from "three";

import { Batch } from "./batch";
import { randomSource } from "./hall";
import { water } from "./lake";

const turn = Math.PI * 2;

// Keep both palettes on the same vertices so the snow follows every branch.
class Foliage extends BufferGeometry {
  private positions: number[] = [];
  private summer: number[] = [];
  private winter: number[] = [];
  private faces: number[] = [];

  vertex(point: Vector3, green: Color, snow: Color): number {
    this.positions.push(point.x, point.y, point.z);
    this.summer.push(green.r, green.g, green.b);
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
function fir(): Foliage {
  const tree = new Foliage();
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

function forest(scene: Group, material: MeshBasicMaterial): Foliage {
  const random = randomSource(501);
  const pines = new Batch();
  const bank = new Batch();
  const stones = randomSource(63);
  const bushes = new Batch();
  const tree = fir();
  for (let i = 0; i < 610; i++) {
    const a = turn * i / 610;
    const shore = 30.8 + 1.4 * Math.sin(a * 7) + 0.56 * Math.cos(a * 13);
    const r = shore + random() * 3.5;
    const h = (0.65 + random() * 2.16) * (0.92 + Math.cos(a * 15) * 0.21 + Math.sin(a * 29) * 0.12);
    const width = h * (0.7 + random() * 0.65);
    const rotation = new Matrix4()
      .makeRotationY(a * 59)
      .setPosition(r * Math.cos(a), water + 0.12, r * Math.sin(a));
    pines.add(random() < 0.5 ? 0xc1dbdf : 0xffffff, [width, h, width], [0, 0, 0], rotation);
    const d = shore - 1.12 - stones() * 0.32;
    const spread = 0.25 + stones() * 0.42;
    const boulder = 0.13 + 0.44 * Math.pow(stones(), 3);
    const rotationY = new Matrix4()
      .makeRotationY(-a)
      .setPosition(d * Math.cos(a), water - 0.09, d * Math.sin(a));
    bank.add(
      stones() > 0.4 ? 0x546765 : 0x9b9976,
      [spread, boulder, spread * 1.1],
      [0, 0, 0],
      rotationY,
    );
    bank.add(0x295449, [1.95, 0.42, 1.26], [1.75, -0.05, 0], rotationY);
    const growth = 0.23 + stones() * 0.45 + 0.12 * Math.sin(a * 24);
    bushes.add(
      stones() > 0.4 ? 0x65a55f : 0x347957,
      [growth, growth * 0.76, growth],
      [0.63, 0.31, 0],
      rotationY,
    );
  }
  scene.add(
    bushes.mesh(new IcosahedronGeometry(1, 0), new MeshLambertMaterial()),
    bank.mesh(new SphereGeometry(1, 7, 4), new MeshLambertMaterial()),
    pines.mesh(tree, material),
  );
  return tree;
}

function leafVertex(shape: Foliage, p: Vector3, variation: number): number {
  const t = Math.min(1, Math.max(0, 0.31 + 0.52 * p.y - 0.16 * p.x + variation));
  const color = new Color(0x165553).lerp(new Color(0x53a15b), Math.pow(t, 1.9));
  color.lerp(new Color(0xd3ee72), Math.pow(t, 4));
  const frost = new Color(0x224650).lerp(new Color(0xf6fcff), Math.min(1, t * 1.52));
  return shape.vertex(p, color, frost);
}

// Break up the edge of each clump with overlapping sprays of leaves. Shade
// whole sprays together so the silhouette stays readable from across the room.
function canopy(): Foliage {
  const shape = new Foliage();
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
  for (let i = 0; i < 94; i++) {
    const a = i * 2.4;
    const y = 1.0 - i * 0.018;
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
  const firs = forest(scene, leaves);
  const shape = canopy();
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
    shape.freeze(snow);
    firs.freeze(snow);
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
