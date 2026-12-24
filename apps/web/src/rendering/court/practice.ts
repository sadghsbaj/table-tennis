import {
  cancelStroke,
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
  facing: number,
  swipe: number | null,
) => void;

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
  controls: RallyControls = { block: true },
): Practice {
  const log = new PracticeLog();
  let alternate = false;
  let player = practicePlayer();
  const previousFeet = { ...player.position };
  let previousYaw = player.yaw;
  let input: PracticeInput | undefined;
  let hand = createRallyHand(player);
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
    Object.assign(previousFeet, player.position);
    previousYaw = player.yaw;
  }

  function move(endMs: number): void {
    rememberPose();
    const sample = input?.step(endMs);
    log.sample(machine, player, hand, controls, alternate, !!rehearsal, sample);
    const live = sample && !rehearsal && machine.age >= 0 && !machine.struck;
    current = stepRallyHand(hand, player, controls, sample, live ? machine.ball : undefined);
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
      previousYaw + (player.yaw - previousYaw) * alpha,
      hand.aiming === null ? null : hand.swipe,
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
    setInput(source) {
      input = source;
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
    restart(options = controls, vary = alternate) {
      input?.skipTo(performance.now());
      controls = options;
      alternate = vary;
      log.next();
      player = practicePlayer();
      hand = createRallyHand(player);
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
