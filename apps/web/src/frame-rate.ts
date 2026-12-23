export interface FrameMeter {
  frame(timestamp: number): void;
  reset(): void;
}

// Count frame intervals on the browser timeline, independently of simulation ticks.
export function createFrameMeter(publish: (fps: number | null) => void): FrameMeter {
  let start: number | undefined;
  let intervals = 0;
  return {
    frame(timestamp) {
      if (start === undefined) {
        start = timestamp;
        return;
      }
      intervals++;
      const elapsed = timestamp - start;
      if (elapsed >= 500) {
        publish(Math.round(intervals * 1000 / elapsed));
        start = timestamp;
        intervals = 0;
      }
    },
    reset() {
      start = undefined;
      intervals = 0;
      publish(null);
    },
  };
}
