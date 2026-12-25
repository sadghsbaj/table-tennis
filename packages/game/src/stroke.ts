import { SIMULATION_HZ } from "./world";
import type { Counter } from "./partner";

function clamp(x: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, x));
}

function smoothstep(x: number, low: number, high: number): number {
  const t = clamp((x - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

export const RECOVERY = 0.61;
export const LEAD = { start: 0, end: 0.57 };
export const TRAIL = { start: 0.29, end: 0.97 };
export const READY_X = -0.085;
export const READY_Z = -1.84;

export interface Stroke {
  seconds: number;
  phase: number;
  forehand: boolean;
  lockIn: number;
  tuck: number;
  face: Counter["contact"];
  short: number;
  wind: number;
  approach: number;
  recovery: number;
  load: number;
  low: number;
  dx: number;
  dz: number;
}

// The Blender studies meet the ball at 0.70 s. Retiming the two halves
// separately leaves enough follow-through even on a very fast return.
export function counterMotion(counter: Counter, age: number): Stroke | undefined {
  const { position, yaw } = counter.contact;
  const forehand = Math.cos(yaw) < 0;
  const seconds = (age - counter.at) / SIMULATION_HZ;
  if (seconds >= RECOVERY)
    return;
  const wind = clamp(counter.duration / SIMULATION_HZ - 0.04, 0.1, 0.58);
  const approach = clamp(1 + seconds / wind, 0, 1);
  const recovery = clamp(seconds / RECOVERY, 0, 1);
  const phase = 0.7 * approach + 0.9 * recovery;
  const short = smoothstep(position.z, -1.44, -0.93);
  const lateral = position.x + (forehand ? 0.52 : -0.10) - READY_X;
  const depth = position.z - (0.41 + 0.43 * short) - READY_Z;
  const load = smoothstep(approach, 0, 0.8) * (1 - smoothstep(recovery, 0.24, 1));
  return {
    seconds,
    phase,
    forehand,
    lockIn: Math.min(0.23, counter.duration / SIMULATION_HZ * 0.49),
    tuck: forehand ? 0 : Math.max(short, 0.84 * (1 - smoothstep(Math.abs(position.x), 0.05, 0.70))),
    face: counter.contact,
    short,
    wind,
    approach,
    recovery,
    load,
    low: clamp(1.055 - position.y - 0.05 * short, 0, 0.14),
    dx: lateral + (counter.clearance ?? 0),
    dz: clamp(depth, -0.34, 0.30),
  };
}
