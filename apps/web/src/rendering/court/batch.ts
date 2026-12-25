import { Color, InstancedMesh, Matrix4, Object3D, type BufferGeometry, type Material } from "three";

type Triple = [number, number, number];

// Bake repeated static parts into one draw call, including their local transforms.
export class Batch {
  private part = new Object3D();
  private matrices: Matrix4[] = [];
  private colors: Color[] = [];

  add(color: number, size: Triple, position: Triple, parent?: Matrix4): void {
    this.part.position.set(...position);
    this.part.scale.set(...size);
    this.part.updateMatrix();
    const matrix = this.part.matrix.clone();
    if (parent)
      matrix.premultiply(parent);
    this.matrices.push(matrix);
    this.colors.push(new Color(color));
  }

  mesh(geometry: BufferGeometry, material: Material): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, this.matrices.length);
    this.matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    this.colors.forEach((color, index) => mesh.setColorAt(index, color));
    return mesh;
  }
}
