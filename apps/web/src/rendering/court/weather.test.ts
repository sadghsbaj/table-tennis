import { Color, DirectionalLight, InstancedMesh, Scene } from "three";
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

test("snow covers the distant shrubs and sunlight restores their leaves", () => {
  const scene = new Scene();
  const sun = new DirectionalLight();
  const sky = createEnvironment(scene, sun);
  sky.change("Sunny");
  const shrubs = scene.getObjectByName("Shore shrubs");
  if (!(shrubs instanceof InstancedMesh))
    throw new Error("Missing shrubs on the far bank");

  const vertices = shrubs.geometry.getAttribute("position");
  let top = 0;
  for (let i = 1; i < vertices.count; i++) {
    if (vertices.getY(i) > vertices.getY(top))
      top = i;
  }
  const summer = shrubs.geometry.getAttribute("color");
  const leaves = new Color().fromBufferAttribute(summer, top);
  expect(leaves.g).toBeGreaterThan(leaves.b);

  sky.change("Snow");
  const snow = new Color().fromBufferAttribute(shrubs.geometry.getAttribute("color"), top);
  expect(snow.b).toBeGreaterThan(0.8);
  expect(snow.r).toBeGreaterThan(0.8);

  sky.change("Sunny");
  expect(shrubs.geometry.getAttribute("color")).toBe(summer);
  disposeModel(scene);
  sun.shadow.dispose();
});
