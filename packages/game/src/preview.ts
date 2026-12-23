import { createGameState, type GameState } from "./state";
import { SIMULATION_HZ, TABLE } from "./world";
import type { MatchFormat } from "./lineup";

export interface BallPreview {
  readonly state: GameState;
  step(): void;
  sampleX(alpha: number): number;
}

// The scripted preview crosses half the table in one second.
const HALF_WIDTH = TABLE.width / 2;
const CROSSING_SECONDS = 2;
const SPEED = TABLE.width / CROSSING_SECONDS;
const CROSSING_TICKS = CROSSING_SECONDS * SIMULATION_HZ;

export function createBallPreview(format: MatchFormat): BallPreview {
  const state = createGameState(format);
  const { position, velocity } = state.ball;
  let previousX = position.x;
  velocity.x = SPEED;

  return {
    state,
    step() {
      previousX = position.x;
      state.tick += 1;
      // Start halfway through a rightward crossing. Whole ticks avoid accumulated drift.
      const phase = (state.tick + CROSSING_TICKS / 2) % (2 * CROSSING_TICKS);
      const fromCenter = 1 - 2 * Math.abs(phase - CROSSING_TICKS) / CROSSING_TICKS;
      position.x = fromCenter * HALF_WIDTH;
      velocity.x = phase < CROSSING_TICKS ? SPEED : -SPEED;
    },
    sampleX(alpha) {
      return previousX + (position.x - previousX) * alpha;
    },
  };
}
