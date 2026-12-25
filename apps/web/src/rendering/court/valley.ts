import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SphereGeometry,
} from "three";

import { Batch } from "./batch";
import { randomSource } from "./hall";

const turn = Math.PI * 2;
const water = -1.12;

// Fold a strip around the lake. Vary both height and distance so the flanks
// catch different amounts of light even when seen from the same window.
function ridge(radius: number, height: number, color: number): Mesh {
  const shape = new PlaneGeometry(1, 1, 256, 5);
  const position = shape.getAttribute("position");

  for (let i = 0; i < position.count; i++) {
    const a = turn * (i % 257) / 256;
    const t = Math.floor(i / 257) / 5;
    const peak = 0.66 +
      0.24 * Math.cos(7 * a + radius) +
      0.13 * Math.sin(16 * a) +
      0.05 * Math.cos(41 * a);
    const r = radius *
      (1 - 0.26 * t + 0.038 * Math.sin(23 * a + 2 * t) + 0.018 * Math.sin(55 * a + t));
    position.setXYZ(i, r * Math.cos(a), water - 0.25 + height * (1 - t) * peak, r * Math.sin(a));
  }
  shape.computeVertexNormals();
  return new Mesh(shape, new MeshLambertMaterial({ color, side: DoubleSide, flatShading: true }));
}

function skyDome(): Mesh<SphereGeometry, MeshBasicMaterial> {
  const shape = new SphereGeometry(95, 36, 48);
  const gradient = [];
  const horizon = new Color(0xfff9df);
  const blue = new Color(0x54b8f4);
  const position = shape.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const t = Math.min(1, Math.max(0, position.getY(i) / 43));
    gradient.push(...horizon.clone().lerp(blue, Math.sqrt(t)).toArray());
  }
  shape.setAttribute("color", new Float32BufferAttribute(gradient, 3));
  return new Mesh(shape, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false }));
}

function cloudBank(scene: Group): MeshLambertMaterial {
  const random = randomSource(173);
  const clouds = new Batch();
  for (let i = 0; i < 16; i++) {
    const a = turn * i / 16;
    const h = 10 + random() * 11;
    for (let j = -5; j <= 5; j++) {
      const radius = 1 + random() * 2 + 2 * Math.cos(j / 4);
      const angle = a + j * 0.032;
      clouds.add(
        0xffffff,
        [radius, radius * 0.66, radius],
        [Math.cos(angle) * 51, h + radius * 0.63, Math.sin(angle) * 51],
      );
    }
  }
  const material = new MeshLambertMaterial({ emissive: 0x868988 });
  scene.add(clouds.mesh(new SphereGeometry(1, 8, 6), material));
  return material;
}

function sailboat(): Group {
  const boat = new Group();
  boat.renderOrder = 1;
  boat.position.set(-24, water, -4.4);
  boat.rotation.y = 1.33;
  const hull = new Batch();
  hull.add(0x234562, [1.72, 0.16, 0.48], [0, 0.03, 0]);
  hull.add(0xfff9d6, [1.84, 0.065, 0.5], [0, 0.14, 0]);
  hull.add(0x94644b, [0.032, 2.1, 0.032], [0.12, 1, 0]);
  const sail = new BufferGeometry();
  const positions: number[] = [];
  const colors: number[] = [];
  function triangle(
    color: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
  ): void {
    positions.push(ax, ay, 0, bx, by, 0, cx, cy, 0);
    const tint = new Color(color);
    for (let i = 0; i < 3; i++)
      colors.push(tint.r, tint.g, tint.b);
  }
  triangle(0xfff9ee, -0.81, 0.3, 0.08, 0.3, 0.08, 1.98);
  triangle(0xff9a54, 0.17, 0.3, 0.79, 0.3, 0.17, 1.64);
  triangle(0xff5421, 0.12, 2.02, -0.34, 1.98, 0.12, 1.91);
  sail.setAttribute("position", new Float32BufferAttribute(positions, 3));
  sail.setAttribute("color", new Float32BufferAttribute(colors, 3));
  boat.add(
    hull.mesh(new BoxGeometry(), new MeshLambertMaterial()),
    new Mesh(sail, new MeshBasicMaterial({ side: DoubleSide, vertexColors: true })),
  );
  return boat;
}

function lake(scene: Group): MeshLambertMaterial {
  const surface = new MeshLambertMaterial({ color: 0x42b7c9 });
  const lake = new Mesh(new PlaneGeometry(140, 140), surface);
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = water;
  const sparks = new Batch();
  const random = randomSource(33);
  for (let i = 0; i < 670; i++) {
    const a = random() * turn;
    const r = 8 + random() * 24;
    sparks.add(
      random() < 0.5 ? 0x9de8e0 : 0xe9fff4,
      [0.2 + random() * 1.34, 0.008, 0.04 + random() * 0.14],
      [r * Math.cos(a), water + 0.012, r * Math.sin(a)],
    );
  }
  scene.add(lake, sparks.mesh(new BoxGeometry(), new MeshLambertMaterial()));
  return surface;
}

function treeLine(scene: Group): void {
  const random = randomSource(501);
  const pines = new Batch();
  const bank = new Batch();
  for (let i = 0; i < 730; i++) {
    const angle = turn * i / 730;
    const r = 31 + Math.sin(angle * 12) * 0.6 + random() * 1.1;
    const h = 0.6 + random() * 1.75 + 0.38 * Math.cos(21 * angle);
    const x = r * Math.cos(angle);
    const z = r * Math.sin(angle);
    if (i % 4 === 0)
      bank.add(0x35685e, [2.1, 0.55, 2.1], [x, water - 0.18, z]);
    for (let n = 0; n < 3; n++) {
      const radius = (0.55 - n * 0.085) * h;
      pines.add(
        n === 0 ? 0x174956 : 0x23726a,
        [radius, 0.53 * h, radius],
        [x, water + h * (0.225 + n * 0.22), z],
      );
    }
  }
  scene.add(bank.mesh(new SphereGeometry(1, 6, 4), new MeshLambertMaterial()));
  scene.add(pines.mesh(new CylinderGeometry(0.01, 0.48, 1, 5, 1, true), new MeshLambertMaterial()));
}

// Nearby islands frame gaps out onto the water. Use a single shared canopy
// geometry and a separate group of sunlit tips for a dusting of snow.
function shoreline(scene: Group): MeshLambertMaterial {
  const random = randomSource(512);
  const trunks = new Batch();
  const crowns = new Batch();
  const tips = new Batch();
  const rocks = new Batch();
  function branches(x: number, z: number, height: number): void {
    for (let i = 0; i < 60; i++) {
      const a = i * 2.4;
      const shrub = i > 21;
      const d = shrub ? random() * 1.6 : random() * 1.2;
      const cx = x + Math.sin(a) * d;
      const cz = z + Math.cos(a) * d;
      const y = shrub ? random() * 0.54 - 0.18 : height - 0.72 - d * 0.45 + random() * 0.6;
      const size = (shrub ? 0.17 : 0.54) + random() * 0.34;
      crowns.add(shrub ? 0x237957 : 0x38855b, [size, size * 0.82, size], [cx, y, cz]);
      tips.add(
        random() < 0.5 ? 0xc1db64 : 0x85cb61,
        [size, size * 0.71, size],
        [cx - 0.045, y + size * 0.31, cz],
      );
    }
  }
  for (const [x, z, height] of [
    [-7.3, 2.2, 4.8],
    [-9.2, 4.3, 4],
    [-8.3, -5.7, 4.6],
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
    rocks.add(0x53756b, [2.36, 1.3, 2.19], [x, water - 0.12, z]);
    trunks.add(0x71463a, [0.15, height, 0.15], [x, height / 2 - 0.65, z]);
    for (let i = 0; i < 3; i++) {
      const fork = new Matrix4().makeRotationY(i * turn / 3 + height);
      fork.multiply(new Matrix4().makeRotationZ(0.65));
      fork.setPosition(x, height - 2.42, z);
      trunks.add(0x71463a, [0.074, 1.52, 0.074], [0, 0.74, 0], fork);
    }
    branches(x, z, height);
  }
  const leaves = new MeshLambertMaterial();
  const frost = new MeshLambertMaterial();
  const shape = new SphereGeometry(1, 7, 4);
  scene.add(
    rocks.mesh(shape, leaves),
    trunks.mesh(new CylinderGeometry(0.56, 1, 1, 8), leaves),
    crowns.mesh(shape, leaves),
    tips.mesh(shape, frost),
  );
  return frost;
}

export function createValley(scene: Group): (sky: number, snow: boolean) => void {
  const dome = skyDome();
  dome.renderOrder = 2;
  const mountains = ridge(66, 16, 0x557caf);
  const hills = ridge(44, 7.4, 0x327b83);
  scene.add(dome, mountains, hills);
  const clouds = cloudBank(scene);
  const boat = sailboat();
  scene.add(boat);
  const surface = lake(scene);
  treeLine(scene);
  const frost = shoreline(scene);
  return (sky, snow) => {
    boat.visible = !snow;
    dome.material.color.setHex(sky);
    clouds.color.setHex(sky);
    surface.color.setHex(snow ? 0x9ebdce : 0x42b7c9);
    frost.emissive.setHex(snow ? 0xacbfd4 : 0x000000);
    frost.color.setHex(snow ? 0x293848 : 0xffffff);
  };
}
