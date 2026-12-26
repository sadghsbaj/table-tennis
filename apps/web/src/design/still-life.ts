import { BALL, TABLE, type Appearance } from "@table-tennis/game";
import {
  DirectionalLight,
  Group,
  MathUtils,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  WebGLRenderer,
} from "three";

import { createHall, randomSource } from "../rendering/court/hall";
import { disposeModel, finish, paint, softShadow } from "../rendering/court/model";
import { paddleModel } from "../rendering/court/paddle";
import { createTable } from "../rendering/court/table";
import { createEnvironment, type Weather } from "../rendering/court/weather";
import { viewport } from "../rendering/renderer";

// Fine rubber stippling is only visible at this camera distance.
function stipple(ctx: CanvasRenderingContext2D): void {
  const random = randomSource(63);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 3) {
    for (let x = 0; x < 512; x += 3) {
      ctx.fillStyle = "rgba(0,0,0," + random() * 0.16 + ")";
      ctx.fillRect(x + y % 2, y, 2, 2);
    }
  }
}

function equipment(): { props: Group; equip: (style: Appearance["paddle"]) => void } {
  const group = new Group();
  const blade = paddleModel(false);
  blade.rubber.map = paint(512, 512, stipple);
  blade.rotation.set(-Math.PI / 2 - 0.02, 0, -0.04, "YXZ");
  blade.position.y = 0.009;
  blade.traverse((part) => part.castShadow = true);
  const surface = finish(0xffffff, 0.45);
  surface.map = paint(512, 256, (ctx) => {
    ctx.fillStyle = "#fffcf0";
    ctx.fillRect(0, 0, 512, 256);
    ctx.translate(256, 128);
    ctx.transform(1, 0, -0.28, 1, 0, 0);
    ctx.fillStyle = "#253853";
    for (const x of [-11, -2, 7])
      ctx.fillRect(x, -9, 5, 16);
  });
  const ball = new Mesh(new SphereGeometry(BALL.radius, 64, 32), surface);
  ball.position.set(0.104, BALL.radius, -0.051);
  ball.rotation.set(-0.2, -0.84, 0.12);
  ball.castShadow = true;
  const underBlade = softShadow(0.25, 0.25);
  underBlade.position.set(0.003, 0.0004, 0.001);
  underBlade.material.opacity = 0.9;
  const grip = softShadow(0.078, 0.19);
  grip.position.set(-0.005, 0.0006, 0.112);
  grip.rotation.z = 0.04;
  const underBall = softShadow(0.07, 0.07);
  underBall.position.set(ball.position.x, 0.0005, ball.position.z);
  group.add(blade, ball, underBlade, grip, underBall);
  group.position.set(0.28, TABLE.height + 0.0004, 1.05);
  return { props: group, equip: blade.refinish };
}

// A separate camera and still life keep the menu out of the game renderer.
interface BackdropScene {
  change(weather: Weather): void;
  equip(style: Appearance["paddle"]): void;
  setMode(active: boolean, still: boolean, editing: boolean): void;
  dispose(): void;
}

export function mountBackdrop(canvas: HTMLCanvasElement): BackdropScene | undefined {
  const context = canvas.getContext("webgl2", { antialias: true });
  if (!context)
    return;
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.01, 110);
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00008;
  sun.shadow.normalBias = 0.0003;
  const environment = createEnvironment(scene, sun);
  const { props, equip } = equipment();
  scene.add(sun, createHall(), createTable(), props);
  Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, bottom: -1.6, top: 1.6 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.position.set(-9, 7.3, -1.7);
  const observer = new ResizeObserver(resize);
  let frame = 0;
  let active = true;
  let still = false;
  let previous = 0;
  let orbit = 0;
  let aim = 0;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  function pointer(event: PointerEvent): void {
    if (!active || still)
      return;
    aim = (event.clientX / window.innerWidth - 0.5) * 0.048;
  }
  function compose(): void {
    if (!props.visible) {
      camera.position.set(0, 1.15, 2.4);
      camera.rotation.set(0.06, 0.25, 0, "YXZ");
      return;
    }
    const angle = 0.48 + orbit;
    const distance = Math.max(0.46, 0.75 / camera.aspect);
    camera.position.copy(props.position);
    camera.position.x += Math.sin(angle) * distance;
    camera.position.z += Math.cos(angle) * distance;
    camera.position.y += distance * 0.31;
    camera.rotation.set(-0.174, angle, 0, "YXZ");
  }
  function draw(time: number): void {
    if (!still)
      frame = requestAnimationFrame(draw);
    // Follow the pointer at display cadence, ease off once the camera settles.
    const moving = !reduced.matches && Math.abs(aim - orbit) > 0.0001;
    if (!moving && !still && time - previous < 30)
      return;
    const elapsed = Math.min(0.1, (time - previous) / 1000);
    orbit = reduced.matches ? 0 : MathUtils.damp(orbit, aim, 5, elapsed);
    compose();
    environment.advance(elapsed);
    previous = time;
    environment.reflect(renderer, camera);
    renderer.render(scene, camera);
  }
  function resize(): void {
    cancelAnimationFrame(frame);
    if (!active || document.hidden || context?.isContextLost())
      return;
    const size = viewport(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
    if (!size)
      return;
    // Reassigning even the same canvas size clears the last frame.
    if (canvas.width !== size.width || canvas.height !== size.height)
      renderer.setSize(size.width, size.height, false);
    camera.aspect = size.aspect;
    camera.fov = MathUtils.radToDeg(2 * Math.atan(0.36));
    // Wide windows reveal more of the hall on both sides of the still life.
    const inset = Math.min(size.width, 1.8 * size.height) * 0.178;
    camera.setViewOffset(size.width, size.height, -inset, 0, size.width, size.height);
    renderer.shadowMap.needsUpdate = true;
    frame = requestAnimationFrame(draw);
  }
  observer.observe(canvas);
  window.addEventListener("pointermove", pointer);
  document.addEventListener("visibilitychange", resize);
  canvas.addEventListener("webglcontextrestored", resize);
  canvas.addEventListener("webglcontextlost", resize);
  return {
    equip,
    setMode(next, hold, editing) {
      const showEquipment = !editing;
      const reframe = props.visible !== showEquipment;
      if (active === next && still === hold && !reframe)
        return;
      const resume = active && still && !hold;
      active = next;
      still = hold;
      props.visible = showEquipment;
      cancelAnimationFrame(frame);
      if (reframe)
        resize();
      else if (resume && !document.hidden && !context.isContextLost()) {
        previous = performance.now();
        frame = requestAnimationFrame(draw);
      } else if (active && !still)
        resize();
    },
    change(weather: Weather) {
      environment.change(weather);
      renderer.shadowMap.needsUpdate = true;
    },
    dispose() {
      observer.disconnect();
      window.removeEventListener("pointermove", pointer);
      document.removeEventListener("visibilitychange", resize);
      canvas.removeEventListener("webglcontextrestored", resize);
      canvas.removeEventListener("webglcontextlost", resize);
      cancelAnimationFrame(frame);
      disposeModel(scene);
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}
