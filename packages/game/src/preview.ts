export const SIMULATION_HZ = 120;

interface BallPreview {
  step(): void;
  sample(alpha: number): number;
}

// One second from the center to either edge. No court dimensions or physics yet.
export function createBallPreview(): BallPreview {
  let offset = 0;
  let previous = 0;
  let direction = 1;

  return {
    step() {
      previous = offset;
      offset += direction;
      if (Math.abs(offset) === SIMULATION_HZ)
        direction *= -1;
    },
    sample(alpha) {
      return (previous + (offset - previous) * alpha) / SIMULATION_HZ;
    },
  };
}
