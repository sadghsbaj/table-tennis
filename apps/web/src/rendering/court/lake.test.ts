import { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { expect, test, vi } from "vitest";

import { createLake, reflectionLayer, water } from "./lake";
import { disposeModel } from "./model";

test("the mirrored camera follows the view and reuses the reflection between moves", () => {
  const scene = new Scene();
  const outside = new Group();
  scene.add(outside);
  const lake = createLake(scene, outside);
  const camera = new PerspectiveCamera(50, 1.6, 0.025, 110);
  camera.position.set(1, 2.1, 3);
  camera.lookAt(0, 0.75, 0);
  const render = vi.fn();
  const renderer = {
    render,
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    shadowMap: { needsUpdate: false },
  };
  lake.change(0xffffff, false);
  lake.reflect(renderer, camera);
  const mirror = render.mock.calls[0]?.[1];
  if (!(mirror instanceof PerspectiveCamera))
    throw new Error("Missing reflection camera");
  expect(mirror.layers.isEnabled(reflectionLayer)).toBe(true);
  expect(mirror.layers.isEnabled(0)).toBe(false);
  const shore = new Vector3(1, water, -16);
  const direct = shore.clone().project(camera);
  const reflected = shore.clone().project(mirror);
  expect(reflected.x).toBeCloseTo(direct.x);
  expect(reflected.y).toBeCloseTo(-direct.y);
  lake.advance(0.1);
  lake.reflect(renderer, camera);
  expect(render).toHaveBeenCalledTimes(1);

  camera.position.x += 0.7;
  lake.reflect(renderer, camera);
  camera.aspect = 1;
  camera.updateProjectionMatrix();
  lake.reflect(renderer, camera);
  lake.change(0xd9e8ef, false);
  lake.reflect(renderer, camera);
  expect(render).toHaveBeenCalledTimes(4);
  renderer.shadowMap.needsUpdate = true;
  lake.reflect(renderer, camera);
  expect(render).toHaveBeenCalledTimes(5);
  expect(renderer.shadowMap.needsUpdate).toBe(true);
  expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(null);
  disposeModel(scene);
});
