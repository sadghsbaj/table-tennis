import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SkinnedMesh,
  SRGBColorSpace,
  Texture,
  type Material,
  type Object3D,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

type Point = [number, number, number];

export function finish(color: number, roughness = 0.65): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness });
}

export function paint(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx)
    throw new Error("Missing texture canvas");
  draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function box(
  parent: Object3D,
  material: Material,
  size: Point,
  center: Point,
  radius = 0,
): Mesh {
  const geometry = radius ? new RoundedBoxGeometry(...size, 2, radius) : new BoxGeometry(...size);
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...center);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function cylinder(
  parent: Object3D,
  material: Material,
  radius: number,
  height: number,
  center: Point,
): Mesh {
  const mesh = new Mesh(new CylinderGeometry(radius, radius, height, 24), material);
  mesh.position.set(...center);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function panel(
  parent: Object3D,
  material: Material,
  width: number,
  height: number,
  center: Point,
): Mesh {
  const mesh = new Mesh(new PlaneGeometry(width, height), material);
  mesh.position.set(...center);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function collectMaterial(material: Material, resources: Set<{ dispose(): void }>): void {
  resources.add(material);
  for (const value of Object.values(material)) {
    if (value instanceof Texture)
      resources.add(value);
  }
}

// Cloned assemblies share their geometry, finishes and maps.
export function disposeModel(root: Object3D): void {
  const resources = new Set<{ dispose(): void }>();
  root.traverse((part) => {
    if (!(part instanceof Mesh))
      return;
    if (part instanceof SkinnedMesh)
      resources.add(part.skeleton);
    if (part instanceof InstancedMesh)
      resources.add(part);
    resources.add(part.geometry);
    const materials = Array.isArray(part.material) ? part.material : [part.material];
    for (const material of materials) {
      collectMaterial(material, resources);
    }
  });
  for (const resource of resources)
    resource.dispose();
}
