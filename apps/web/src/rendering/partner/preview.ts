import {
  AnimationMixer,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import type { Appearance } from "@table-tennis/game";

import { disposeModel, finish, softShadow } from "../court/model";
import { paddleModel } from "../court/paddle";
import { viewport } from "../renderer";

import { loadFigure, outfit } from "./figure";
import { joint } from "./limb";
import { kits } from "./palette";

export type Framing = "Full" | "Face" | "Outfit" | "Paddle";
type Body = Appearance["body"];

function stage(scene: Scene): (look: Appearance) => void {
  const edge = finish(0x263953);
  const surface = finish(0x8cabc8);
  const disk = new Mesh(new CylinderGeometry(0.65, 0.63, 0.053, 96), [edge, surface, edge]);
  disk.position.y = -0.027;
  disk.receiveShadow = true;
  const band = finish(0x57b8ff);
  const stripe = new Mesh(new CylinderGeometry(0.649, 0.646, 0.009, 96, 1, true), band);
  stripe.position.y = -0.011;
  const shade = softShadow(1.13, 0.74);
  shade.position.y = 0.001;
  shade.material.opacity = 0.44;
  const key = new DirectionalLight(0xffeed9, 2.15);
  key.position.set(-2.2, 4.5, 2.7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 3;
  key.shadow.normalBias = 0.003;
  key.shadow.bias = -0.00015;
  Object.assign(
    key.shadow.camera,
    { left: -1, right: 1, top: 1.8, bottom: -0.86, near: 1, far: 9 },
  );
  key.shadow.camera.updateProjectionMatrix();
  const rim = new DirectionalLight(0xbadfff, 2.5);
  rim.position.set(1, 2, -2);
  scene.add(disk, stripe, shade, key, rim, new HemisphereLight(0xfafcff, 0xe4c6b7, 1.9));
  return (look) => {
    band.emissive.set(kits[look.kit].Team);
    band.color.set(kits[look.kit].Team);
  };
}

interface Player {
  model: Object3D;
  mixer: AnimationMixer;
  change(look: Appearance): void;
}

async function makePlayer(body: Body): Promise<Player> {
  const { scene: model, animations } = await loadFigure(body, "Preview");
  const clip = animations.find((item) => item.name === "17 Ready");
  if (!clip)
    throw new Error("Missing ready pose");
  const kit = outfit(model);
  const mixer = new AnimationMixer(model);
  mixer.clipAction(clip).play();
  const socket = joint(model, "Paddle");
  model.traverse((part) => part.castShadow = part instanceof Mesh);
  const blade = paddleModel(true);
  blade.position.y = 0.047;
  socket.add(blade);
  return {
    model,
    mixer,
    change(look: Appearance) {
      kit.change(look);
      blade.refinish(look.paddle);
    },
  };
}

const shots = {
  Full: { yaw: -0.44, elevation: 0.13, height: 2.15, width: 1.56 },
  Face: { yaw: -0.12, elevation: -0.05, height: 0.56, width: 0.55 },
  Outfit: { yaw: -0.33, elevation: 0.035, height: 1.29, width: 1.23 },
  Paddle: { yaw: -0.44, elevation: 0.08, height: 0.36, width: 0.35 },
};

class Orbit {
  private centre = new Vector3(0, 0.83, 0);
  private aim = new Vector3();
  private distance = 4;
  private elevation = 0.13;
  private angle = shots.Full.yaw;
  private goal = shots.Full.yaw;

  rotate(delta: number): void {
    this.goal += delta;
  }

  get turning(): boolean {
    return Math.abs(this.goal - this.angle) > 0.0001;
  }

  centreView(view: Framing): void {
    const delta = shots[view].yaw - this.angle;
    this.goal = this.angle + Math.atan2(Math.sin(delta), Math.cos(delta));
  }

  draw(camera: PerspectiveCamera, root: Object3D, body: Body, view: Framing, blend: number): void {
    const dy = body === "Female" ? -0.06 : 0;
    const shot = shots[view];
    this.angle = MathUtils.lerp(this.angle, this.goal, blend);
    root.rotation.y = this.angle;
    if (view === "Full")
      this.aim.set(0, 0.765 + dy / 4, 0);
    else if (view === "Face")
      root.localToWorld(this.aim.set(0.04, 1.54 + dy, 0.14));
    else if (view === "Outfit")
      this.aim.set(0, 1.12 + dy, 0.13);
    else
      this.aim.set(0, 1.12, 0);
    const distance = Math.max(shot.height, shot.width / camera.aspect) /
      (2 * Math.tan(camera.fov * Math.PI / 360));
    this.centre.lerp(this.aim, blend);
    this.distance = MathUtils.lerp(this.distance, distance, blend);
    this.elevation = MathUtils.lerp(this.elevation, shot.elevation, blend);
    camera.position.copy(this.centre);
    camera.position.y += this.distance * Math.sin(this.elevation);
    camera.position.z += this.distance * Math.cos(this.elevation);
    camera.lookAt(this.centre);
  }
}

export interface Preview {
  change(look: Appearance): void;
  frame(view: Framing): void;
  rotate(radians: number): void;
  dispose(): void;
}

export function preview(canvas: HTMLCanvasElement, loaded: (look?: Appearance) => void): Preview
  | undefined {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!context)
    return;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const root = new Group();
  // Keep the entire grip visible when inspecting the finish from either side.
  const sample = paddleModel(false);
  sample.position.set(0.022, 1.155, 0);
  sample.rotation.z = -0.55;
  root.add(sample);
  const scene = new Scene();
  const tint = stage(scene);
  scene.add(root);
  const camera = new PerspectiveCamera(28, 1, 0.02, 20);
  const orbit = new Orbit();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const actors = new Map<Body, Promise<Player>>();
  let active: Player | undefined;
  let body: Body = "Male";
  let view: Framing = "Full";
  let closed = false;
  let revision = 0;
  let previous = 0;
  let request = 0;
  let visible = false;

  function invalidate(): void {
    if (visible && !request && !closed)
      request = requestAnimationFrame(draw);
  }

  function resize(): void {
    const size = viewport(canvas.clientWidth, canvas.clientHeight, devicePixelRatio);
    if (!size)
      return;
    camera.aspect = size.aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(size.width, size.height, false);
    previous = 0;
    invalidate();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  reduced.addEventListener("change", invalidate);
  canvas.addEventListener("webglcontextrestored", resize);
  resize();

  function draw(now: number): void {
    request = 0;
    if (!active || !visible || closed || context?.isContextLost())
      return;
    const dt = Math.min(0.06, (now - previous) / 1000);
    const blend = !previous || reduced.matches ? 1 : 1 - Math.exp(-dt * 10);
    previous = now;
    sample.visible = view === "Paddle";
    active.model.visible = !sample.visible;
    if (!sample.visible)
      active.mixer.update(reduced.matches ? 0 : dt);
    orbit.draw(camera, root, body, view, blend);
    renderer.render(scene, camera);
    // The isolated paddle is a still life. Dragging or changing its finish
    // wakes it up without keeping an idle scene on the GPU.
    if (!reduced.matches && (!sample.visible || orbit.turning))
      invalidate();
  }

  function show(player: Player, look: Appearance): void {
    if (active !== player) {
      active?.model.removeFromParent();
      active = player;
      root.add(player.model);
    }
    body = look.body;
    visible = true;
    player.change(look);
    sample.refinish(look.paddle);
    tint(look);
    invalidate();
    loaded(look);
  }

  return {
    change(look) {
      const current = ++revision;
      let player = actors.get(look.body);
      if (!player) {
        player = makePlayer(look.body);
        actors.set(look.body, player);
      }
      void player.then(
        (actor) => {
          if (!closed && revision === current)
            show(actor, look);
        },
        () => {
          actors.delete(look.body);
          if (!closed && revision === current) {
            visible = false;
            loaded();
          }
        },
      );
    },
    frame(next) {
      if (next !== view && (next === "Paddle" || view === "Paddle")) {
        previous = 0;
        if (!reduced.matches)
          canvas.animate(
            [
              { opacity: 0, transform: "translateY(8px) scale(.95)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 235, easing: "ease-out" },
          );
      }
      orbit.centreView(next);
      view = next;
      invalidate();
    },
    rotate(delta) {
      orbit.rotate(delta);
      invalidate();
    },
    dispose() {
      closed = true;
      observer.disconnect();
      reduced.removeEventListener("change", invalidate);
      canvas.removeEventListener("webglcontextrestored", resize);
      cancelAnimationFrame(request);
      for (const actor of actors.values())
        void actor.then(({ model }) => disposeModel(model), () => {});
      root.clear();
      disposeModel(sample);
      for (const child of scene.children)
        if (child instanceof DirectionalLight)
          child.shadow.dispose();
      disposeModel(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
