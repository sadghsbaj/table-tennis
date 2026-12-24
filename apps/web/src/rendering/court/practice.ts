import { createBallMachine, SIMULATION_HZ, stepBallMachine } from "@table-tennis/game";

import { createFixedStepClock } from "../../fixed-step";

import { recordFlight, type FlightPath } from "./trajectory";

export interface Practice {
  advance(timestamp: number): void;
  suspend(): void;
  setPaused(paused: boolean): void;
  restart(): void;
}

type Draw = (path: Pick<FlightPath, "samples">, time: number, ready: number, feed: number) => void;

// Keep just the current feed. Record live ticks so a future paddle can change
// the flight, including the part of a tick after a contact.
export function createPractice(draw: Draw): Practice {
  let machine = createBallMachine();
  const loadTicks = -machine.age;
  let track = recordFlight(machine.ball);
  let clock = createFixedStepClock(step);
  let paused = false;

  function step(): void {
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
    const age = machine.age - 1 + alpha;
    const ready = age < 0 ? Math.max(0, 1 + age / loadTicks) : 0;
    draw(track, Math.max(0, age / SIMULATION_HZ), ready, machine.feed);
  }

  display(0);
  return {
    advance(timestamp) {
      if (!paused)
        display(clock.advance(timestamp));
    },
    suspend() {
      clock.pause();
    },
    setPaused(value) {
      clock.pause();
      paused = value;
    },
    restart() {
      machine = createBallMachine();
      track = recordFlight(machine.ball);
      clock = createFixedStepClock(step);
      paused = false;
      display(0);
    },
  };
}
