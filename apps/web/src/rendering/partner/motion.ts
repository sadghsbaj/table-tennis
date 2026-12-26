import {
  counterMotion,
  serverFor,
  SIMULATION_HZ,
  TOSS_TICKS,
  type Stroke,
  type Training,
} from "@table-tennis/game";
import {
  AnimationMixer,
  MathUtils,
  type AnimationAction,
  type AnimationClip,
  type Object3D,
} from "three";

import type { RemoteMotion, RemotePose } from "./remote";

const { smoothstep, clamp } = MathUtils;
export { counterMotion, LEAD, TRAIL, RECOVERY, READY_X, READY_Z } from "@table-tennis/game";
export interface Motion {
  remote?: RemotePose;
  stroke: Stroke | undefined;
  contact: number;
  hold: number;
  lift: number;
  feed: number;
  serving: boolean;
  lean: number;
}

function openingMotion(training: Training, age: number): {
  elapsed: number;
  feed: number;
  time: number;
} {
  const { service, outcome } = training;
  const openingAt = service?.server === "bot" ? service.at : 0;
  const elapsed = (age - openingAt) / SIMULATION_HZ + (service?.server === "player" ? 1 : 0);
  const nextBot = training.match
    ? training.match.server === "bot"
    : !service || serverFor(service.mode, service.turn + Number(outcome !== "Let")) === "bot";
  const reset = training.decision && nextBot && !training.match?.winner
    ? smoothstep(age - training.restartAt, -55, -1)
    : 0;
  const opening = 1 - smoothstep(elapsed, 0.14, 0.59);
  const feed = Math.max(opening, reset);
  // Clip markers for release (1.10 s) and contact (1.65 s).
  const flight = service ? TOSS_TICKS / SIMULATION_HZ : 0.4;
  const toss = elapsed < -flight ? 1.1 + elapsed + flight : 1.65 + 0.55 * elapsed / flight;
  return { elapsed, feed, time: reset ? 0.75 : clamp(toss, 0.75, 2.6) };
}

function pose(training: Training | RemoteMotion, age: number): {
  remote?: RemotePose;
  elapsed: number;
  feed: number;
  time: number;
  stroke?: Stroke;
  phase: number;
  swing: number;
  short: number;
  forehand: number;
} {
  if ("game" in training) {
    const remote = training.at(age);
    const { phase, swing, short, forehand } = remote;
    return { ...training.opening(age), remote, phase, swing, short, forehand };
  }
  const stroke = training.counter && counterMotion(training.counter, age);
  const phase = stroke?.phase ?? 0;
  return {
    ...openingMotion(training, age),
    stroke,
    phase,
    swing: smoothstep(phase, 0, 0.25) * (1 - smoothstep(phase, 1.22, 1.6)),
    short: stroke?.short ?? 0,
    forehand: Number(stroke?.forehand ?? false),
  };
}

// Sample absolute simulation time. A pause, a repeated frame or a new
// display refresh rate must never let a clip run ahead of the live ball.
export function createMotion(model: Object3D, clips: AnimationClip[]): (
  training: Training | RemoteMotion,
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

  return (training, age) => {
    const sample = pose(training, age);
    const { elapsed, feed, phase, stroke, short: touch, forehand, remote } = sample;
    serve.weight = feed;
    serve.time = sample.time;
    const swing = sample.swing * (1 - feed);
    const drive = swing * (1 - touch);
    fore.time = back.time = foreShort.time = backShort.time = phase;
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
      remote,
      stroke,
      contact: remote?.swing ?? contact,
      lift: smoothstep(seconds, -0.31, -0.23) *
        (1 - smoothstep(seconds, 0.21, 0.34)) *
        (1 - contact),
      hold,
      feed,
      serving: "game" in training || !!training.service,
      lean,
    };
  };
}
