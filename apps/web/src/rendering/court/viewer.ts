import {
  Color,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { viewport } from "../renderer";
import type { FrameMeter } from "../../frame-rate";

import { createEquipment } from "./equipment";
import { createHall } from "./hall";
import { disposeModel } from "./model";
import { createTable } from "./table";

export interface CourtViewer {
  reset(): void;
  dispose(): void;
}

function sunlight(): DirectionalLight {
  const sun = new DirectionalLight(0xfff5df, 2.22);
  sun.position.set(-3.8, 5, 1.6);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.1, far: 14 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.003;
  sun.shadow.radius = 3;
  sun.castShadow = true;
  return sun;
}

export function mountCourt(canvas: HTMLCanvasElement, meter: FrameMeter): CourtViewer | null {
  const context = canvas.getContext("webgl2", { antialias: true });
  if (!context)
    return null;
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new Scene();
  const sun = sunlight();
  const camera = new PerspectiveCamera(45, 1, 0.025, 24);
  camera.position.set(2.89, 1.64, 2.04);
  const orbit = new OrbitControls(camera, canvas);
  orbit.target.set(0, 0.35, 0);
  orbit.minDistance = 1.68;
  orbit.maxDistance = 3.86;
  orbit.minPolarAngle = 0.025;
  // Clear the bench at the back of the orbit and the tabletop at close range.
  orbit.maxPolarAngle = Math.PI / 2 - 0.12;
  orbit.enablePan = false;
  orbit.rotateSpeed = 0.65;
  orbit.update();
  orbit.saveState();

  let frame: number | undefined;
  let disposed = false;
  const observer = new ResizeObserver(resize);

  function pause(): void {
    if (frame !== undefined)
      cancelAnimationFrame(frame);
    frame = undefined;
    meter.reset();
  }

  function draw(timestamp: number): void {
    renderer.render(scene, camera);
    meter.frame(timestamp);
    frame = requestAnimationFrame(draw);
  }

  function resize(): void {
    if (disposed)
      return;
    const { width, height } = canvas.getBoundingClientRect();
    const size = viewport(width, height, window.devicePixelRatio);
    if (!size || document.hidden || renderer.getContext().isContextLost()) {
      pause();
      return;
    }
    camera.aspect = size.aspect;
    // Keep room for the full length when the phone is held upright.
    camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.max(0.39, 0.54 / size.aspect)));
    camera.updateProjectionMatrix();
    renderer.setSize(size.width, size.height, false);
    if (frame === undefined)
      frame = requestAnimationFrame(draw);
  }

  function restore(): void {
    renderer.shadowMap.needsUpdate = true;
    resize();
  }

  function dispose(): void {
    if (disposed)
      return;
    disposed = true;
    pause();
    observer.disconnect();
    canvas.removeEventListener("webglcontextlost", pause);
    orbit.dispose();
    canvas.removeEventListener("webglcontextrestored", restore);
    document.removeEventListener("visibilitychange", resize);
    window.removeEventListener("resize", resize);
    disposeModel(scene);
    sun.shadow.dispose();
    renderer.dispose();
  }

  try {
    scene.background = new Color(0xbde3f7);
    scene.add(sun, new HemisphereLight(0xe5f2ff, 0xffdebc, 1.94));
    scene.add(createHall());
    scene.add(createTable());
    scene.add(createEquipment());
    canvas.addEventListener("webglcontextlost", pause);
    canvas.addEventListener("webglcontextrestored", restore);
    document.addEventListener("visibilitychange", resize);
    window.addEventListener("resize", resize);
    observer.observe(canvas);
    restore();
    return { reset: () => orbit.reset(), dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
