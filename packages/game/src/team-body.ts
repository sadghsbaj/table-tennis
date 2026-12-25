import { counterMotion, READY_X, READY_Z } from "./stroke";
import type { BodySweep } from "./body-contact";
import type { PaddlePose } from "./paddle";
import type { Counter } from "./partner";
import type { BallState } from "./state";
import type { Vector3 } from "./world";

export interface TeamPose {
  x: number;
  z: number;
  blade: PaddlePose;
}

// Rotate around Y, including angular velocity and the paddle's local axes.
// The rig and every planned stroke face +Z in the actor's own frame.
export function halfTurn({ x, y, z }: Vector3): Vector3 {
  return { x: -x, y, z: -z };
}

export function turnBall(ball: BallState): BallState {
  return {
    position: halfTurn(ball.position),
    velocity: halfTurn(ball.velocity),
    angularVelocity: halfTurn(ball.angularVelocity),
  };
}

export function worldBlade(blade: PaddlePose, origin: number, home: boolean): PaddlePose {
  const relative = home ? halfTurn(blade.position) : { ...blade.position };
  relative.x += origin;
  return (
    home
      ? { position: relative, yaw: Math.PI + blade.yaw, pitch: -blade.pitch, roll: blade.roll }
      : { ...blade, position: relative }
  );
}

export function bodyPose(
  blade: PaddlePose,
  origin: number,
  home: boolean,
  counter: Counter | undefined,
  age: number,
): TeamPose {
  const stroke = counter && counterMotion(counter, age);
  const sign = home ? -1 : 1;
  const x = READY_X + (stroke ? stroke.dx * stroke.load : 0);
  const z = READY_Z + (stroke ? stroke.dz * stroke.load : 0);
  return {
    x: origin + sign * x,
    z: sign * Math.min(-1.73, z),
    blade: worldBlade(blade, origin, home),
  };
}

// Compact swept capsules in metres. Only simulation poses affect contacts,
// including when the local body is hidden or the model is still loading.
type Joint = "hips"
  | "chest"
  | "chin"
  | "crown"
  | "shoulder"
  | "elbow"
  | "hand"
  | "freeShoulder"
  | "freeElbow"
  | "leftFoot"
  | "rightFoot";

function joints({ x, z, blade }: TeamPose): Record<Joint, Vector3> {
  const side = Math.sign(z);
  // The hand wraps around the handle along the paddle's negative Y axis.
  const { pitch, yaw, roll, position } = blade;
  const along = Math.cos(roll) * 0.126;
  const across = Math.sin(roll) * 0.126;
  const hand = {
    x: position.x + Math.cos(yaw) * across,
    y: position.y - Math.cos(pitch) * along + Math.sin(pitch) * Math.sin(yaw) * across,
    z: position.z - Math.sin(pitch) * along - Math.cos(pitch) * Math.sin(yaw) * across,
  };
  return {
    hips: { x, y: 0.78, z },
    chest: { x, y: 1.28, z: z - side * 0.09 },
    chin: { x, y: 1.47, z: z - side * 0.16 },
    crown: { x, y: 1.61, z: z - side * 0.17 },
    shoulder: { x: x + side * 0.17, y: 1.26, z: z - side * 0.07 },
    elbow: { x: x + side * 0.2, y: 0.98, z: z - side * 0.075 },
    hand,
    freeShoulder: { x: x - side * 0.18, y: 1.25, z: z - side * 0.07 },
    freeElbow: { x: x - side * 0.235, y: 1.04, z: z - side * 0.135 },
    leftFoot: { x: x - 0.22, y: 0.12, z },
    rightFoot: { x: x + 0.22, y: 0.12, z },
  };
}

const parts: [BodySweep["part"], number, Joint, Joint][] = [
  ["torso", 0.158, "hips", "chest"],
  ["head", 0.108, "chin", "crown"],
  ["arm", 0.06, "shoulder", "elbow"],
  ["arm", 0.04, "elbow", "hand"],
  ["hand", 0.04, "hand", "hand"],
  ["arm", 0.06, "freeShoulder", "freeElbow"],
  ["leg", 0.081, "hips", "leftFoot"],
  ["leg", 0.081, "hips", "rightFoot"],
];

export function teamBody(from: TeamPose, to: TeamPose): BodySweep[] {
  const a = joints(from);
  const b = joints(to);
  return parts.map(
    ([part, radius, i, j]) => ({
      part,
      radius,
      from: { a: a[i], b: a[j] },
      to: { a: b[i], b: b[j] },
    }),
  );
}
