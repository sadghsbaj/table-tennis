import {
  BackSide,
  BoxGeometry,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
} from "three";

import { Batch } from "./batch";
import { plantValley } from "./foliage";
import { randomSource } from "./hall";
import { reflectionLayer, water } from "./lake";

const turn = Math.PI * 2;

// Fold a strip around the lake. Vary both height and distance so the flanks
// catch different amounts of light even when seen from the same window.
function ridge(radius: number, height: number, color: number): Mesh {
  const segments = 512;
  const shape = new PlaneGeometry(1, 1, segments, 12);
  const colors: number[] = [];
  const base = new Color(color);
  const position = shape.getAttribute("position");

  for (let i = 0; i < position.count; i++) {
    const a = turn * (i % (segments + 1)) / segments;
    const t = Math.floor(i / (segments + 1)) / 12;
    const peak = 0.66 +
      0.24 * Math.cos(7 * a + radius) +
      0.13 * Math.sin(16 * a) +
      0.05 * Math.cos(41 * a) +
      0.016 * Math.sin(91 * a) +
      0.009 * Math.cos(179 * a);
    const r = radius *
      (1 - 0.13 * t + 0.038 * Math.sin(23 * a + 2 * t) + 0.018 * Math.sin(55 * a + t));
    const y = height * (1 - t) * peak;
    const crest = Math.min(1, Math.max(0, (y + 1.1 * Math.cos(a * 42) - 8.6) * 0.46));
    const shade = base.clone().multiplyScalar(0.74 + 0.29 * t + 0.12 * Math.sin(a * 48 + t));
    shade.lerp(new Color(0xfff9ea), crest);
    colors.push(shade.r, shade.g, shade.b);
    position.setXYZ(i, r * Math.cos(a), water - 0.25 + y, r * Math.sin(a));
  }
  shape.setAttribute("color", new Float32BufferAttribute(colors, 3));
  shape.computeVertexNormals();
  return new Mesh(shape, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }));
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
  const hull = new Shape();
  hull.moveTo(-0.88, 0.16);
  hull.quadraticCurveTo(0.05, 0.1, 1.02, 0.24);
  hull.quadraticCurveTo(0.68, -0.09, 0.43, -0.09);
  hull.lineTo(-0.72, -0.09);
  const shell = new Mesh(
    new ExtrudeGeometry(hull, { depth: 0.43, bevelEnabled: false }),
    new MeshLambertMaterial({ color: 0x264363 }),
  );
  shell.position.z = -0.215;
  boat.add(shell);
  const spars = new Batch();
  spars.add(0xfff2d5, [1.78, 0.05, 0.45], [0.02, 0.15, 0]);
  spars.add(0x875137, [0.024, 2.1, 0.024], [0.12, 1, 0]);
  spars.add(0x815439, [0.94, 0.025, 0.026], [-0.34, 0.28, 0]);
  boat.add(spars.mesh(new BoxGeometry(), new MeshLambertMaterial()));
  function cloth(shape: Shape, color: number): void {
    boat.add(
      new Mesh(new ShapeGeometry(shape), new MeshBasicMaterial({ side: DoubleSide, color })),
    );
  }
  const main = new Shape();
  main.moveTo(0.09, 1.97);
  main.quadraticCurveTo(-0.59, 1.33, -0.8, 0.31);
  main.quadraticCurveTo(-0.37, 0.38, 0.09, 0.31);
  cloth(main, 0xfffae7);
  const jib = new Shape();
  jib.moveTo(0.17, 1.78);
  jib.lineTo(0.88, 0.37);
  jib.quadraticCurveTo(0.52, 0.32, 0.17, 0.26);
  jib.quadraticCurveTo(0.37, 0.92, 0.17, 1.78);
  cloth(jib, 0xff9140);
  const flag = new Shape();
  flag.moveTo(0.12, 2.07);
  flag.lineTo(-0.34, 1.98);
  flag.lineTo(0.12, 1.94);
  cloth(flag, 0xff5221);
  return boat;
}

export function createValley(scene: Group): (sky: number, snow: boolean) => void {
  const dome = skyDome();
  dome.renderOrder = 2;
  const mountains = ridge(62, 15, 0x50719d);
  const hills = ridge(43, 6.7, 0x297072);
  scene.add(dome, mountains, hills);
  const clouds = cloudBank(scene);
  const boat = sailboat();
  scene.add(boat);
  const foliage = plantValley(scene);
  scene.traverse((part) => part.layers.enable(reflectionLayer));
  return (sky, snow) => {
    boat.visible = !snow;
    dome.material.color.setHex(sky);
    clouds.color.setHex(sky);
    foliage(sky, snow);
  };
}
