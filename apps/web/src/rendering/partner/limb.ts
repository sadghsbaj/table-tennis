import { Quaternion, Vector3, type Object3D } from "three";

export function joint(model: Object3D, name: string): Object3D {
  const part = model.getObjectByName(name);
  if (!part)
    throw new Error("Missing practice joint " + name);
  return part;
}

export function rotate(part: Object3D, rotation: Quaternion): void {
  if (part.parent)
    rotation.premultiply(part.parent.getWorldQuaternion(new Quaternion()).invert());
  part.quaternion.copy(rotation);
}

// Rotate the whole bend plane from the authored pose onto the new reach.
// The cosine rule locates the elbow (or knee) without stretching the skin.
export class Limb {
  readonly model: Object3D;
  readonly top: Object3D;
  readonly middle: Object3D;
  readonly end: Object3D;
  readonly length: number;
  private readonly upper: number;
  private readonly lower: number;

  constructor(model: Object3D, names: [string, string, string]) {
    this.model = model;
    this.top = joint(model, names[0]);
    this.middle = joint(model, names[1]);
    this.end = joint(model, names[2]);
    this.upper = this.middle.position.length();
    this.lower = this.end.position.length();
    this.length = this.upper + this.lower;
  }

  solve(goal: Vector3, rotation: Quaternion, hint?: Vector3): void {
    const origin = this.top.getWorldPosition(new Vector3());
    const upper = this.middle.getWorldPosition(new Vector3()).sub(origin);
    const reach = this.end.getWorldPosition(new Vector3()).sub(origin);
    const lower = reach.clone().sub(upper);
    const axis = goal.clone().sub(origin);
    if (axis.lengthSq() < 1e-10)
      return;
    const distance = Math.max(
      Math.abs(this.upper - this.lower) + 0.0001,
      Math.min(axis.length(), this.length - 0.0001),
    );
    axis.normalize();
    const pole = new Vector3();
    if (hint)
      pole.copy(hint).addScaledVector(axis, -axis.dot(hint)).normalize();
    if (pole.lengthSq() < 1e-10) {
      const line = reach.normalize();
      pole.copy(upper).addScaledVector(line, -line.dot(upper)).normalize();
      pole.applyQuaternion(new Quaternion().setFromUnitVectors(line, axis));
    }
    const along = (distance ** 2 + this.upper ** 2 - this.lower ** 2) / (2 * distance);
    const across = Math.sqrt(Math.max(0, this.upper ** 2 - along ** 2));
    const bend = pole.multiplyScalar(across).addScaledVector(axis, along);
    const next = axis.multiplyScalar(distance).sub(bend);
    const shoulder = this.top.getWorldQuaternion(new Quaternion());
    const elbow = this.middle.getWorldQuaternion(new Quaternion());
    shoulder.premultiply(new Quaternion().setFromUnitVectors(upper.normalize(), bend.normalize()));
    elbow.premultiply(new Quaternion().setFromUnitVectors(lower.normalize(), next.normalize()));
    rotate(this.top, shoulder);
    rotate(this.middle, elbow);
    rotate(this.end, rotation);
  }
}
