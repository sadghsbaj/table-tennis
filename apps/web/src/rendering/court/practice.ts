import {
  createBallMachine,
  createGameState,
  createPaddle,
  placePaddle,
  SIMULATION_HZ,
  stepBallMachine,
  stepFootwork,
  stepPaddle,
  type PlayerState,
} from "@table-tennis/game";

import { createFixedStepClock } from "../../fixed-step";
import type { Controls } from "../../input/controls";

import { recordFlight, type FlightPath } from "./trajectory";
import type { DrawPaddle } from "./paddle";

type PracticeInput = Pick<Controls, "step" | "skipTo" | "reset">;

export interface Practice {
  setInput(input: PracticeInput | undefined): void;
  advance(timestamp: number): void;
  suspend(): void;
  setPaused(paused: boolean): void;
  restart(): void;
}

type Draw = (
  path: Pick<FlightPath, "samples" | "contacts">,
  time: number,
  ready: number,
  feed: number,
) => void;

export type DrawPlayer = (x: number, z: number, manual: boolean) => void;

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
): Practice {
  let player = practicePlayer();
  const previousFeet = { ...player.position };
  let input: PracticeInput | undefined;
  let paddle = createPaddle();
  let current = placePaddle(paddle.pose, player.position);
  let previous = current;
  let machine = createBallMachine();
  const loadTicks = -machine.age;
  let track = recordFlight(machine.ball);
  let clock = createFixedStepClock(step, skip);
  let rehearsal: ReturnType<typeof createFixedStepClock> | undefined;

  function skip(time: number): void {
    input?.skipTo(time);
  }

  function rememberPose(): void {
    previous = current;
    Object.assign(previousFeet, player.position);
  }

  function move(endMs: number): void {
    rememberPose();
    const sample = input?.step(endMs);
    stepFootwork(player, sample?.movement);
    stepPaddle(paddle, sample?.paddle, player);
    current = placePaddle(paddle.pose, player.position);
  }

  function step(endMs: number): void {
    move(endMs);
    const feed = machine.feed;
    const hits = stepBallMachine(machine, { from: previous, to: current });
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
      paddle.manual,
    );
  }

  function display(alpha: number): void {
    displayPlayer(alpha);
    const age = machine.age - 1 + alpha;
    const ready = age < 0 ? Math.max(0, 1 + age / loadTicks) : 0;
    draw(track, Math.max(0, age / SIMULATION_HZ), ready, machine.feed);
  }

  display(0);
  return {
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
      clock.pause();
      rehearsal?.pause();
      input?.reset();
    },
    setPaused(value) {
      clock.pause();
      // Rehearse without consuming the fractional tick of the paused feed.
      rehearsal = value ? createFixedStepClock(move, skip) : undefined;
      rememberPose();
    },
    restart() {
      input?.skipTo(performance.now());
      player = practicePlayer();
      paddle = createPaddle();
      current = placePaddle(paddle.pose, player.position);
      rememberPose();
      machine = createBallMachine();
      track = recordFlight(machine.ball);
      clock = createFixedStepClock(step, skip);
      rehearsal = undefined;
      display(0);
    },
  };
}
