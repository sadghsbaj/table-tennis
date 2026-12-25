import { DirectionalLight, Scene } from "three";
import { expect, test } from "vitest";

import { disposeModel } from "./model";
import { createEnvironment } from "./weather";

test("weather softens hall shadows in place and restores direct sunlight", () => {
  const scene = new Scene();
  const sun = new DirectionalLight();
  const sky = createEnvironment(scene, sun);
  sky.change("Sunny");
  const power = sun.intensity;
  const intensity = sun.shadow.intensity;
  const radius = sun.shadow.radius;
  const sunColor = sun.color.clone();
  const objects: string[] = [];
  scene.traverse((part) => objects.push(part.uuid));

  for (const mode of ["Cloudy", "Rain", "Snow"] as const) {
    sky.change(mode);
    sky.advance(1 / 60);
    expect(sun.intensity).toBeLessThan(power);
    expect(sun.shadow.intensity).toBeLessThan(intensity);
    expect(sun.shadow.radius).toBeGreaterThan(radius);
  }

  sky.change("Sunny");
  expect(sun.intensity).toBe(power);
  expect(sun.color.equals(sunColor)).toBe(true);
  expect(sun.shadow.intensity).toBe(intensity);
  expect(sun.shadow.radius).toBe(radius);
  const after: string[] = [];
  scene.traverse((part) => after.push(part.uuid));
  expect(after).toEqual(objects);
  disposeModel(scene);
  sun.shadow.dispose();
});
