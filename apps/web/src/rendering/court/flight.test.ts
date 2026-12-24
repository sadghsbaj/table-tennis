import { BALL, TABLE } from "@table-tennis/game";
import { Vector3 } from "three";
import { expect, test } from "vitest";

import { launchLimits, sampleFlight, traceFlight } from "./flight";

function values({ min, max, step }: { min: number; max: number; step: number }): number[] {
  const count = Math.round((max - min) / step) + 1;
  return Array.from({ length: count }, (_, index) => min + index * step);
}

test("drop height measures the gap below the ball and ends between ticks", () => {
  const centre = new Vector3();
  for (const height of values(launchLimits.height)) {
    const path = traceFlight({ kind: "drop", height });
    const seconds = Math.sqrt(2 * height / 9.81);
    // At 120 Hz, linear interpolation stays within 0.1 mm of the parabola.
    expect(Math.abs(path.duration - seconds)).toBeLessThan(0.0001);
    sampleFlight(path, 0, centre);
    expect(centre.y - BALL.radius - TABLE.height).toBeCloseTo(height, 12);
    const start = centre.clone();
    sampleFlight(path, seconds / 2, centre);
    expect(Math.abs(centre.y - (start.y - height / 4))).toBeLessThan(0.0001);
    sampleFlight(path, path.duration, centre);
    expect(centre.y - BALL.radius).toBeCloseTo(TABLE.height, 12);
    expect(centre.x).toBe(start.x);
    expect(centre.z).toBe(start.z);
  }
});

test("every selectable shot clears the net and reaches the far side of the table", () => {
  const centre = new Vector3();
  for (const speed of values(launchLimits.speed)) {
    for (const angle of values(launchLimits.angle)) {
      const path = traceFlight({ kind: "shot", speed, angle });
      sampleFlight(path, 0, centre);
      const start = centre.clone();
      sampleFlight(path, path.duration, centre);
      expect(centre.y - BALL.radius).toBeCloseTo(TABLE.height, 12);
      expect(centre.z).toBeLessThan(0);
      expect(centre.z).toBeGreaterThan(-TABLE.length / 2);
      expect(Math.abs(centre.x)).toBeLessThan(TABLE.width / 2);
      // Horizontal speed is constant. Include the whole ball as it passes the net.
      const secondsPerMetre = path.duration / (start.z - centre.z);
      for (const z of [BALL.radius, 0, -BALL.radius]) {
        sampleFlight(path, (start.z - z) * secondsPerMetre, centre);
        expect(centre.y - BALL.radius).toBeGreaterThan(TABLE.height + TABLE.netHeight);
      }
    }
  }
});

test("the launch angle divides speed between vertical and horizontal motion", () => {
  const path = traceFlight({ kind: "shot", speed: 4.5, angle: 20 });
  const centre = new Vector3();
  sampleFlight(path, 0, centre);
  const start = centre.clone();
  sampleFlight(path, 0.2, centre);
  const angle = 20 * Math.PI / 180;
  expect(centre.y).toBeCloseTo(start.y + 0.9 * Math.sin(angle) - 0.1962, 12);
  expect(Math.hypot(centre.x - start.x, centre.z - start.z)).toBeCloseTo(0.9 * Math.cos(angle), 12);
  sampleFlight(path, 0, centre);
  expect(centre).toEqual(start);
});
