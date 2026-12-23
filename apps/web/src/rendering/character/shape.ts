import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  Skeleton,
  SkinnedMesh,
  Sphere,
  SphereGeometry,
  Uint16BufferAttribute,
  type Bone,
  type Material,
  type Object3D,
} from "three";

type Point = [number, number, number];
type Ring = [y: number, widthRadius: number, depthRadius: number, z?: number, x?: number];

export function oval(parent: Object3D, material: Material, center: Point, radii: Point): Mesh {
  const part = new Mesh(new SphereGeometry(1, 24, 16), material);
  part.position.set(...center);
  part.scale.set(...radii);
  part.castShadow = true;
  parent.add(part);
  return part;
}

// Join horizontal elliptical sections from bottom to top. Front is at U = 0.5.
function surface(rings: Ring[], segments: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const bottom = rings[0]?.[0] ?? 0;
  const top = rings.at(-1)?.[0] ?? 1;
  for (const [row, [y, rx, rz, z = 0, x = 0]] of rings.entries()) {
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const angle = (u - 0.5) * 2 * Math.PI;
      positions.push(x + rx * Math.sin(angle), y, z + rz * Math.cos(angle));
      uv.push(u, (y - bottom) / (top - bottom));
      if (row > 0 && i < segments) {
        const a = (row - 1) * (segments + 1) + i;
        const b = a + segments + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function contour(parent: Object3D, material: Material, rings: Ring[], segments = 32): Mesh {
  const part = new Mesh(surface(rings, segments), material);
  part.castShadow = true;
  parent.add(part);
  return part;
}

// Rings are in the straight limb's rest space, centred at the hinge.
// Blend over a wider area inside the bend to leave room for the crease.
export function limbSkin(
  upper: Bone,
  hinge: Bone,
  material: Material,
  rings: Ring[],
  inside: 1 | -1,
): SkinnedMesh {
  const geometry = surface(rings, 32);
  const position = geometry.getAttribute("position");
  const indices: number[] = [];
  const weights: number[] = [];
  let radius = 0;
  for (let i = 0; i < position.count; i++) {
    radius = Math.max(radius, Math.hypot(position.getX(i), position.getY(i), position.getZ(i)));
    const depth = inside * position.getZ(i);
    const span = 0.035 + 1.65 * Math.max(0, depth);
    const t = Math.max(0, Math.min(1, 0.5 + position.getY(i) / (2 * span)));
    const weight = t * t * (3 - 2 * t);
    indices.push(0, 1, 0, 0);
    weights.push(weight, 1 - weight, 0, 0);
  }
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(indices, 4));
  geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  const mesh = new SkinnedMesh(geometry, material);
  const toUpper = new Matrix4().makeTranslation(hinge.position);
  mesh.bind(new Skeleton([upper, hinge], [toUpper, new Matrix4()]), new Matrix4());
  // Rotating either segment preserves distance to the hinge in every pose.
  mesh.boundingSphere = new Sphere(undefined, radius + 1e-6);
  mesh.castShadow = true;
  hinge.add(mesh);
  return mesh;
}
