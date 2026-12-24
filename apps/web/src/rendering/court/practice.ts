import {
  createBallMachine,
  createPaddle,
  SIMULATION_HZ,
  stepBallMachine,
  stepPaddle,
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

type Draw = (path: Pick<FlightPath, "samples">, time: number, ready: number, feed: number) => void;

// Keep just the current feed. Record live ticks so a future paddle can change
// the flight, including the part of a tick after a contact.
export function createPractice(draw: Draw, drawPaddle?: DrawPaddle): Practice {
  let input: PracticeInput | undefined;
  let paddle = createPaddle();
  let previous = paddle.pose;
  let machine = createBallMachine();
  const loadTicks = -machine.age;
  let track = recordFlight(machine.ball);
  let clock = createFixedStepClock(step, skip);
  let rehearsal: ReturnType<typeof createFixedStepClock> | undefined;

  function skip(time: number): void {
    input?.skipTo(time);
  }

  function move(endMs: number): void {
    const motion = input?.step(endMs);
    previous = paddle.pose;
    if (!motion) {
      paddle.target.x = previous.position.x;
      paddle.target.z = previous.position.z;
    }
    stepPaddle(paddle, motion?.paddle ?? { right: 0, forward: 0 });
  }

  function step(endMs: number): void {
    move(endMs);
    const feed = machine.feed;
    const hits = stepBallMachine(machine);
    if (feed !== machine.feed)
      track = recordFlight(machine.ball);
    if (machine.age <= 0)
      return;
    const end = machine.age / SIMULATION_HZ;
    for (const hit of hits)
      track.contact(hit, end - 1 / SIMULATION_HZ + hit.time);
    track.record(machine.ball, end);
  }

  function display(alpha: number): void {
    drawPaddle?.(previous, paddle.pose, alpha);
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
        drawPaddle?.(previous, paddle.pose, alpha);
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
      previous = paddle.pose;
    },
    restart() {
      input?.skipTo(performance.now());
      paddle = createPaddle();
      previous = paddle.pose;
      machine = createBallMachine();
      track = recordFlight(machine.ball);
      clock = createFixedStepClock(step, skip);
      rehearsal = undefined;
      display(0);
    },
  };
}
