import { SIMULATION_HZ } from "@table-tennis/game";

const MICROS_PER_SECOND = 1_000_000;
const MAX_FRAME_US = 100_000;

interface FixedStepClock {
  advance(timestampMs: number): number;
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
    advance(timestampMs) {
      const nowUs = Math.round(timestampMs * 1000);
      if (lastUs !== undefined && nowUs > lastUs) {
        const elapsed = nowUs - lastUs;
        if (elapsed > MAX_FRAME_US)
          skipTo?.((nowUs - MAX_FRAME_US) / 1000);
        remainder += Math.min(elapsed, MAX_FRAME_US) * SIMULATION_HZ;
        while (remainder >= MICROS_PER_SECOND) {
          remainder -= MICROS_PER_SECOND;
          step((nowUs * SIMULATION_HZ - remainder) / (1000 * SIMULATION_HZ));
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
