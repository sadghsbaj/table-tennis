import {
  cancelStroke,
  CLASSIC,
  createBallMachine,
  createGameState,
  createRallyHand,
  SIMULATION_HZ,
  stepBallMachine,
  stepRallyHand,
  type PlayerState,
  type RallyControls,
} from "@table-tennis/game";

import { createFixedStepClock } from "../../fixed-step";
import type { Controls } from "../../input/controls";

import { PracticeLog } from "./practice-log";
import { recordFlight, type FlightPath } from "./trajectory";
import type { DrawPaddle } from "./paddle";

type PracticeInput = Pick<Controls, "step" | "skipTo" | "reset">;

export interface Practice {
  setInput(input: PracticeInput | undefined): void;
  advance(timestamp: number): void;
  suspend(): void;
  setPaused(paused: boolean): void;
  restart(controls?: RallyControls, alternate?: boolean): void;
  log: PracticeLog;
}

type Draw = (
  path: Pick<FlightPath, "samples" | "contacts">,
  time: number,
  ready: number,
  feed: number,
  log: PracticeLog,
) => void;

export type DrawPlayer = (
  x: number,
  z: number,
  manual: boolean,
  viewYaw: number,
  facing: number,
  armed: boolean,
) => void;

const FOLLOW = 1 - Math.exp(-1 / (0.14 * SIMULATION_HZ));

function practicePlayer(): PlayerState {
  const seat = createGameState("singles").home[0];
  if (!seat)
    throw new Error("Missing practice player");
  return seat;
}

// Physics and rendering share both world poses and the exact impact times.
export function createPractice(
  draw: Draw,
  drawPaddle?: DrawPaddle,
  drawPlayer?: DrawPlayer,
  profile: RallyControls = CLASSIC,
): Practice {
  const log = new PracticeLog();
  let alternate = false;
  let player = practicePlayer();
  const previousFeet = { ...player.position };
  let viewYaw = 0;
  let previousYaw = 0;
  let input: PracticeInput | undefined;
  let hand = createRallyHand(player, profile);
  let current = hand.blade;
  let previous = current;
  let machine = createBallMachine();
  const loadTicks = -machine.age;
  let track = recordFlight(machine.ball);
  let clock = createFixedStepClock(step, skip);
  let rehearsal: ReturnType<typeof createFixedStepClock> | undefined;

  function skip(time: number): void {
    cancelStroke(hand);
    input?.skipTo(time);
  }

  function rememberPose(): void {
    previous = current;
    previousYaw = viewYaw;
    Object.assign(previousFeet, player.position);
  }

  function move(endMs: number): void {
    rememberPose();
    const sample = input?.step(endMs);
    log.sample(machine, player, hand, profile, alternate, !!rehearsal, sample);
    const live = sample && !rehearsal && machine.age >= 0 && !machine.struck;
    current = stepRallyHand(hand, player, profile, sample, live ? machine.ball : undefined);
    if (!profile.steadyCamera)
      viewYaw += (0.8 * player.yaw - viewYaw) * FOLLOW;
  }

  function step(endMs: number): void {
    move(endMs);
    const feed = machine.feed;
    const hits = stepBallMachine(machine, { from: previous, to: current }, alternate);
    if (feed !== machine.feed)
      log.next();
    log.observe(machine, hand, player);
    if (feed !== machine.feed || machine.age === 0)
      track = recordFlight(machine.ball);
    if (machine.age <= 0)
      return;
    const end = machine.age / SIMULATION_HZ;
    for (const hit of hits)
      track.contact(hit, end - 1 / SIMULATION_HZ + hit.time);
    track.record(machine.ball, end);
  }

  function displayPlayer(alpha: number): void {
    drawPaddle?.(previous, current, alpha);
    drawPlayer?.(
      previousFeet.x + (player.position.x - previousFeet.x) * alpha,
      previousFeet.z + (player.position.z - previousFeet.z) * alpha,
      hand.paddle.manual,
      previousYaw + (viewYaw - previousYaw) * alpha,
      player.yaw,
      hand.aiming !== null,
    );
  }

  function display(alpha: number): void {
    displayPlayer(alpha);
    const age = machine.age - 1 + alpha;
    const ready = age < 0 ? Math.max(0, 1 + age / loadTicks) : 0;
    draw(track, Math.max(0, age / SIMULATION_HZ), ready, machine.feed, log);
  }

  display(0);
  return {
    log,
    setInput(controls) {
      input = controls;
    },
    advance(timestamp) {
      if (rehearsal) {
        const alpha = rehearsal.advance(timestamp);
        displayPlayer(alpha);
      } else {
        const alpha = clock.advance(timestamp);
        display(alpha);
      }
    },
    suspend() {
      cancelStroke(hand);
      clock.pause();
      rehearsal?.pause();
      input?.reset();
    },
    setPaused(value) {
      cancelStroke(hand);
      clock.pause();
      // Rehearse without consuming the fractional tick of the paused feed.
      rehearsal = value ? createFixedStepClock(move, skip) : undefined;
      rememberPose();
    },
    restart(controls = profile, vary = alternate) {
      input?.skipTo(performance.now());
      profile = controls;
      alternate = vary;
      log.next();
      player = practicePlayer();
      hand = createRallyHand(player, profile);
      viewYaw = 0;
      current = hand.blade;
      rememberPose();
      machine = createBallMachine();
      track = recordFlight(machine.ball);
      clock = createFixedStepClock(step, skip);
      rehearsal = undefined;
      display(0);
    },
  };
}
