import { SIMULATION_HZ } from "@table-tennis/game";

const MICROS_PER_SECOND = 1_000_000;
const MAX_FRAME_US = 100_000;

interface FixedStepClock {
  advance(timestampMs: number, pace?: number): number;
  pause(): void;
}

// Accumulate integer microseconds scaled by Hz to avoid rounding a 1/120 s tick.
export function createFixedStepClock(
  step: (endMs: number) => void,
  skipTo?: (timeMs: number) => void,
): FixedStepClock {
  let lastUs: number | undefined;
  let remainder = 0;

  return {
    advance(timestampMs, pace = 1) {
      const nowUs = Math.round(timestampMs * 1000);
      if (lastUs !== undefined && nowUs > lastUs) {
        const elapsed = nowUs - lastUs;
        if (elapsed > MAX_FRAME_US)
          skipTo?.((nowUs - MAX_FRAME_US) / 1000);
        // Sample input at its real wall-clock boundary even when matching
        // a peer that has fallen a few ticks behind.
        const rate = SIMULATION_HZ * pace;
        remainder += Math.min(elapsed, MAX_FRAME_US) * rate;
        while (remainder >= MICROS_PER_SECOND) {
          remainder -= MICROS_PER_SECOND;
          step((nowUs * rate - remainder) / (1000 * rate));
        }
      }
      lastUs = Math.max(lastUs ?? nowUs, nowUs);
      return remainder / MICROS_PER_SECOND;
    },
    pause() {
      // Keep the fractional step so the first frame back has the same position.
      lastUs = undefined;
    },
  };
}
