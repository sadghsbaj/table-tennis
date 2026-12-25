import { serverFor, SIMULATION_HZ, TOSS_TICKS, type Training } from "@table-tennis/game";
import {
  AnimationMixer,
  MathUtils,
  type AnimationAction,
  type AnimationClip,
  type Object3D,
} from "three";

const { smoothstep, clamp } = MathUtils;
export const RECOVERY = 0.61;
export const LEAD = { start: 0, end: 0.57 };
export const TRAIL = { start: 0.29, end: 0.97 };
export const READY_X = -0.085;
export const READY_Z = -1.84;

type Counter = NonNullable<Training["counter"]>;

interface Stroke {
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

export interface Motion {
  stroke: Stroke | undefined;
  contact: number;
  hold: number;
  lift: number;
  feed: number;
  serving: boolean;
  lean: number;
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
    dx: lateral,
    dz: clamp(depth, -0.34, 0.30),
  };
}

function openingMotion(training: Training, age: number, serve: AnimationAction): {
  elapsed: number;
  feed: number;
} {
  const { service, outcome } = training;
  const openingAt = service?.server === "bot" ? service.at : 0;
  const elapsed = (age - openingAt) / SIMULATION_HZ + (service?.server === "player" ? 1 : 0);
  const nextBot = training.match
    ? training.match.server === "bot"
    : !service || serverFor(service.mode, service.turn + Number(outcome !== "Let")) === "bot";
  const reset = outcome && nextBot && !training.match?.winner
    ? smoothstep(age - training.restartAt, -55, -1)
    : 0;
  const opening = 1 - smoothstep(elapsed, 0.14, 0.59);
  const feed = Math.max(opening, reset);
  // Clip markers for release (1.10 s) and contact (1.65 s).
  const flight = service ? TOSS_TICKS / SIMULATION_HZ : 0.4;
  const toss = elapsed < -flight ? 1.1 + elapsed + flight : 1.65 + 0.55 * elapsed / flight;
  serve.time = reset ? 0.75 : clamp(toss, 0.75, 2.6);
  serve.weight = feed;
  return { elapsed, feed };
}

// Sample absolute simulation time. A pause, a repeated frame or a new
// display refresh rate must never let a clip run ahead of the live ball.
export function createMotion(model: Object3D, clips: AnimationClip[]): (
  training: Training,
  age: number,
) => Motion {
  const mixer = new AnimationMixer(model);
  function action(name: string): AnimationAction {
    const clip = clips.find((item) => item.name === name);
    if (!clip)
      throw new Error("Missing practice animation " + name);
    const track = mixer.clipAction(clip).play();
    track.paused = true;
    return track;
  }

  const ready = action("17 Ready");
  const serve = action("16 Backhand serve");
  const fore = action("03 Forehand drive");
  const back = action("04 Backhand drive");
  const foreShort = action("07 Forehand push");
  const backShort = action("08 Backhand push");

  return (training: Training, age: number) => {
    const { elapsed, feed } = openingMotion(training, age, serve);
    const stroke = training.counter && counterMotion(training.counter, age);
    const phase = stroke?.phase ?? 0;
    const swing = smoothstep(phase, 0, 0.25) * (1 - smoothstep(phase, 1.22, 1.6)) * (1 - feed);
    const touch = stroke?.short ?? 0;
    const drive = swing * (1 - touch);
    fore.time = back.time = foreShort.time = backShort.time = phase;
    const forehand = Number(stroke?.forehand ?? false);
    fore.weight = forehand * drive;
    back.weight = (1 - forehand) * drive;
    foreShort.weight = forehand * swing * touch;
    backShort.weight = (1 - forehand) * swing * touch;
    ready.time = Math.max(0, elapsed) % ready.getClip().duration;
    ready.weight = 1 - feed - swing;
    mixer.update(0);

    const seconds = stroke?.seconds ?? elapsed;
    const wind = stroke?.lockIn ?? 0.23;
    const contact = smoothstep(seconds, -wind, -0.042) * (1 - smoothstep(seconds, 0.05, 0.26));
    // Sink into the short backhand so the shoulder carries the reach.
    const tuck = stroke?.tuck ?? 1;
    const lean = tuck * smoothstep(seconds, -0.28, -0.065) * (1 - smoothstep(seconds, 0.07, 0.30));
    const hold = feed * (1 - smoothstep(serve.time, 1.1, 1.32));
    return {
      stroke,
      contact,
      lift: smoothstep(seconds, -0.31, -0.23) *
        (1 - smoothstep(seconds, 0.21, 0.34)) *
        (1 - contact),
      hold,
      feed,
      serving: !!training.service,
      lean,
    };
  };
}
