import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  SphereGeometry,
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
export function contour(parent: Object3D, material: Material, rings: Ring[], segments = 32): Mesh {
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
  const part = new Mesh(geometry, material);
  part.castShadow = true;
  parent.add(part);
  return part;
}
