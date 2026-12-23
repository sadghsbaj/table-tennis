import {
  AnimationMixer,
  Box3,
  DirectionalLight,
  Group,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SkeletonHelper,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";

import { lightStage } from "../rendering/character/studio";
import { disposeModel } from "../rendering/court/model";
import { viewport } from "../rendering/renderer";
import type { FrameMeter } from "../frame-rate";

const initialAngle = 0.54;
export const angles: { name: string; angle: number }[] = [
  { name: "Reset", angle: initialAngle },
  { name: "Front", angle: 0 },
  { name: "Side", angle: Math.PI / 2 },
  { name: "Back", angle: Math.PI },
];

export interface ModelViewer {
  view(angle: number): void;
  hasBones: boolean;
  bones(visible: boolean): void;
  clip(index: number): void;
  play(playing: boolean): void;
  dispose(): void;
}

export function inspectModel(
  canvas: HTMLCanvasElement,
  model: GLTF,
  meter: FrameMeter,
): ModelViewer {
  // Scale a parent so animation tracks keep their original local coordinates.
  const bounds = new Box3().setFromObject(model.scene, true);
  const size = bounds.getSize(new Vector3());
  const extent = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(extent) || extent <= 0)
    throw new Error("Empty model");
  const scale = 1.8 / extent;
  const center = bounds.getCenter(new Vector3());
  const pivot = new Vector3(0, size.y * scale / 2, 0);
  const root = new Group();
  root.scale.setScalar(scale);
  root.position.copy(pivot).addScaledVector(center, -scale);
  root.add(model.scene);
  root.traverse((part) => part.castShadow = true);

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new Scene();
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0002;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene.add(root, sun);
  lightStage(scene, sun);

  const skeleton = new SkeletonHelper(root);
  if (!Array.isArray(skeleton.material))
    skeleton.material.depthTest = false;
  skeleton.renderOrder = 10;
  skeleton.visible = false;
  scene.add(skeleton);

  const camera = new PerspectiveCamera(32, 1, 0.01, 40);
  const orbit = new OrbitControls(camera, canvas);
  orbit.minDistance = 0.22;
  orbit.maxDistance = 17;
  orbit.rotateSpeed = 0.65;
  const mixer = new AnimationMixer(model.scene);
  let previous = 0;

  function view(angle: number): void {
    orbit.target.copy(pivot);
    camera.position.set(Math.sin(angle), angle === initialAngle ? 0.16 : 0, Math.cos(angle));
    camera.position.multiplyScalar(4.2).add(pivot);
    orbit.update();
  }

  function resize(): void {
    const size = viewport(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
    if (!size)
      return;
    camera.aspect = size.aspect;
    camera.fov = 2 * Math.atan(0.285 / Math.min(1, size.aspect)) * 180 / Math.PI;
    camera.updateProjectionMatrix();
    renderer.setSize(size.width, size.height, false);
  }

  view(initialAngle);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  renderer.setAnimationLoop((now) => {
    if (model.animations.length && mixer.timeScale > 0) {
      mixer.update(Math.min((now - previous) / 1000, 0.1));
      renderer.shadowMap.needsUpdate = true;
    }
    previous = now;
    renderer.render(scene, camera);
    meter.frame(now);
  });

  return {
    view,
    hasBones: skeleton.bones.length > 0,
    bones(visible: boolean) {
      skeleton.visible = visible;
    },
    clip(index: number) {
      mixer.stopAllAction();
      const clip = model.animations.at(index);
      if (clip)
        mixer.clipAction(clip).play();
      renderer.shadowMap.needsUpdate = true;
    },
    play(playing: boolean) {
      mixer.timeScale = playing ? 1 : 0;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      orbit.dispose();
      mixer.stopAllAction();
      mixer.uncacheRoot(model.scene);
      skeleton.dispose();
      disposeModel(scene);
      sun.shadow.dispose();
      renderer.dispose();
      meter.reset();
    },
  };
}
