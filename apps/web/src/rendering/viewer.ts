import {
  decodeLook,
  type Appearance,
  type CourtContact,
  type SeatTicket,
  type TeamRally,
  type Training,
} from "@table-tennis/game";
import {
  DirectionalLight,
  MathUtils,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import type { FrameMeter } from "../frame-rate";

import { createStudio, type Studio } from "./character/studio";
import { createCourtBall } from "./court/ball";
import { DuelDrill } from "./court/duel";
import { createEquipment } from "./court/equipment";
import { createFlightPreview, type FlightPreview } from "./court/flight";
import { createHall } from "./court/hall";
import { createLauncher } from "./court/launcher";
import { disposeModel } from "./court/model";
import { createNetMotion } from "./court/net-motion";
import { createPracticePaddle } from "./court/paddle";
import { createPractice, type DrawPlayer, type Practice } from "./court/practice";
import { returnResult } from "./court/shots";
import { createTable } from "./court/table";
import { createEnvironment, type Environment, type Weather } from "./court/weather";
import { rivalLook } from "./partner/palette";
import { createPartner } from "./partner/partner";
import { createTeamView } from "./partner/team";
import { viewport } from "./renderer";
import type { Stance } from "./character/rig";

type PracticeMode = "duel" | "machine" | "pair" | "doubles" | "rally" | "serve" | "match";
export type ViewMode = "court" | "character" | "flight" | PracticeMode;

function isPractice(mode: ViewMode): mode is PracticeMode {
  return mode !== "court" && mode !== "character" && mode !== "flight";
}

export interface SceneViewer {
  flight?: FlightPreview;
  practice?: Practice;
  weather(mode: Weather): void;
  pose(stance: Stance): void;
  skeleton(visible: boolean): void;
  focus(): void;
  overhead(): void;
  reset(): void;
  setStill(still: boolean): void;
  suspend(): void;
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

function setupCamera(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  mode: ViewMode,
): OrbitControls | undefined {
  if (isPractice(mode))
    return;
  const orbit = new OrbitControls(camera, canvas);
  const character = mode === "character";
  if (character) {
    camera.position.set(1.05, 1.35, 4.7);
    orbit.target.y = 0.9;
  } else if (mode === "flight") {
    camera.position.set(3.25, 1.58, 1.25);
    orbit.target.y = 0.86;
  } else {
    camera.position.set(2.89, 1.64, 2.04);
    orbit.target.y = 0.61;
  }
  orbit.minDistance = character ? 0.75 : 1.68;
  orbit.maxDistance = character ? 7 : 3.86;
  orbit.minPolarAngle = 0.025;
  // Clear the bench at the back of the orbit and the tabletop at close range.
  orbit.maxPolarAngle = character ? Math.PI / 2 : Math.PI / 2 - 0.12;
  orbit.enablePan = character;
  orbit.rotateSpeed = 0.65;
  orbit.update();
  orbit.saveState();
  return orbit;
}

// Keep the path in the open part of the canvas, including the overhead view.
function frameFlight(camera: PerspectiveCamera, width: number, height: number): number {
  // FlightControls docks to the right on short landscape screens.
  if (width >= 500 && height <= 480) {
    camera.setViewOffset(width, height, 146, -26, width, height);
    return Math.max(0.39, 0.61 * height / (width - 292));
  }
  const offset = width <= 544 ? 96 : 60;
  camera.setViewOffset(width, height, 0, offset, width, height);
  const available = Math.max(0.38, 1 - 310 / height);
  return Math.max(0.34, 0.2 / available, 0.61 * height / width);
}

function framing(camera: PerspectiveCamera, width: number, height: number, mode: ViewMode): number {
  if (isPractice(mode)) {
    // At full reach the rubber extends 0.37 units down per unit of depth.
    // Leave a little extra for the grip and a strip for the control bar.
    // Give the partner headroom while keeping the near grip above the HUD.
    const lift = mode !== "machine" && mode !== "pair" ? 20 - 0.037 * height : 20;
    const controls = 62;
    camera.setViewOffset(width, height, 0, lift, width, height);
    const available = Math.max(0.5, 1 - 2 * (controls - lift) / height);
    return Math.max(0.41, 0.75 / camera.aspect, 0.39 / available);
  }
  if (mode === "flight")
    return frameFlight(camera, width, height);
  if (mode === "character") {
    const controlsHeight = width <= 900 ? 260 : 175;
    const available = Math.max(0.45, 1 - controlsHeight / height);
    return Math.max(0.215 / available, 0.125 / camera.aspect);
  }
  return Math.max(0.39, 0.54 / camera.aspect);
}

export type PracticeHit = Extract<CourtContact, { kind: "paddle" }>;
type OnFeed = (
  feed: number,
  last: PracticeHit | undefined,
  result: string,
  training?: Training,
  team?: TeamRally,
) => void;

function practiceHit(contacts: readonly CourtContact[], time: number): PracticeHit | undefined {
  return contacts.find(
    (event): event is PracticeHit => event.kind === "paddle" && event.time <= time,
  );
}

function visibleHit(hit: PracticeHit | undefined, pair: boolean, tracking: boolean): PracticeHit
  | undefined {
  return pair || tracking ? hit : undefined;
}

function teamMiss(height: number): string {
  return height < 0.3 ? "Miss" : "";
}

function rallyResult(training: Training, previous: string, miss: string): string {
  // Leave the last result up while the partner gets the next ball.
  // A manual restart goes straight to the first feed and clears it.
  if (training.age < 0 && training.feed > 1)
    return previous;
  return training.outcome === "Miss" && miss ? miss : training.outcome ?? "";
}

function teamResult(game: TeamRally): string {
  return game.outcome ?? "";
}

function setupPractice(
  scene: Scene,
  onFeed: OnFeed,
  mode: PracticeMode,
  drawPlayer: DrawPlayer,
  ticket?: SeatTicket,
  look?: Appearance,
): Practice {
  const launcher = mode === "machine" || mode === "pair";
  const signal = launcher ? createLauncher(scene) : undefined;
  const showBall = createCourtBall(scene);
  const showNet = createNetMotion(scene);
  const partner = launcher || mode === "duel" || mode === "doubles"
    ? undefined
    : createPartner(scene, rivalLook(look));
  const paired = mode === "pair";
  const solo = mode === "duel";
  let currentFeed = 0;
  let last: PracticeHit | undefined;
  let result = "";
  const draw: Parameters<typeof createPractice>[0] = (
    path,
    time,
    ready,
    feed,
    log,
    training,
    game,
  ) => {
    signal?.(ready);
    const position = showBall(path, time);
    showNet(path, time);
    if (solo)
      return;
    if (game) {
      onFeed(feed, undefined, teamResult(game), undefined, game);
      return;
    }
    if (training) {
      result = rallyResult(training, result, log.miss);
      onFeed(feed, undefined, result, training);
      return;
    }
    const contact = practiceHit(path.contacts, time);
    const hit = visibleHit(contact, paired, log.tracking);
    const miss = paired ? teamMiss(position.y) : log.miss;
    const retain = !paired && feed > 1 && !miss;
    const next = hit ?? (retain ? last : undefined);
    const label = hit ? returnResult(path.contacts, hit, time, position) : retain ? result : miss;
    log.result(hit ? label : miss);
    if (currentFeed !== feed || next !== last || result !== label) {
      currentFeed = feed;
      last = next;
      result = label;
      onFeed(feed, last, result);
    }
  };
  return createPractice(
    draw,
    createPracticePaddle(scene, false, look?.paddle),
    drawPlayer,
    { block: true },
    partner,
    mode === "serve" ? "alternate" : undefined,
    mode === "match"
      ? { difficulty: "Easy", first: Math.random() < 0.5 ? "player" : "bot" }
      : undefined,
    mode === "duel"
      ? new DuelDrill(scene, ticket)
      : mode === "doubles"
        ? { drawTeam: createTeamView(scene) }
        : mode === "pair" ? createPracticePaddle(scene, true) : undefined,
  );
}

export function mountViewer(
  canvas: HTMLCanvasElement,
  meter: FrameMeter,
  mode: ViewMode,
  onFeed: OnFeed,
  onMove: DrawPlayer,
  ticket?: SeatTicket,
  look?: Appearance,
): SceneViewer | null {
  const character = mode === "character";
  const context = canvas.getContext("webgl2", { antialias: true, alpha: character });
  if (!context)
    return null;
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new Scene();
  const sun = sunlight();
  const camera = new PerspectiveCamera(45, 1, 0.025, character ? 24 : 110);
  const orbit = setupCamera(camera, canvas, mode);

  let environment: Environment | undefined;
  let studio: Studio | undefined;
  let flight: FlightPreview | undefined;
  let practice: Practice | undefined;
  let previous: number | undefined;
  let focused = false;
  let frame: number | undefined;
  let disposed = false;
  let suspended = false;
  let still = false;
  const observer = new ResizeObserver(resize);

  function pause(): void {
    if (frame !== undefined)
      cancelAnimationFrame(frame);
    frame = undefined;
    previous = undefined;
    practice?.suspend();
    meter.reset();
  }

  function draw(timestamp: number): void {
    practice?.advance(timestamp);
    if (previous !== undefined) {
      const dt = Math.min(0.1, (timestamp - previous) / 1000);
      flight?.advance(dt);
      environment?.advance(dt);
    }
    previous = still ? undefined : timestamp;
    environment?.reflect(renderer, camera);
    renderer.render(scene, camera);
    meter.frame(timestamp);
    // A paused court keeps the last frame. Resizes and context restores
    // can still schedule a single repaint while the controls are released.
    frame = still ? undefined : requestAnimationFrame(draw);
  }

  function resize(): void {
    if (disposed || suspended)
      return;
    const { width, height } = canvas.getBoundingClientRect();
    const size = viewport(width, height, window.devicePixelRatio);
    if (!size || document.hidden || renderer.getContext().isContextLost()) {
      pause();
      return;
    }
    camera.aspect = size.aspect;
    const tangent = framing(camera, width, height, mode);
    camera.fov = MathUtils.radToDeg(2 * Math.atan(tangent));
    camera.updateProjectionMatrix();
    if (canvas.width !== size.width || canvas.height !== size.height)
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
    orbit?.dispose();
    canvas.removeEventListener("webglcontextrestored", restore);
    document.removeEventListener("visibilitychange", resize);
    window.removeEventListener("resize", resize);
    disposeModel(scene);
    scene.clear();
    sun.shadow.dispose();
    renderer.dispose();
  }

  try {
    scene.add(sun);
    if (character) {
      studio = createStudio(scene, sun);
    } else {
      environment = createEnvironment(scene, sun);
      environment.change("Sunny");
      scene.add(createHall());
      scene.add(createTable());
      if (isPractice(mode))
        practice = setupPractice(
          scene,
          onFeed,
          mode,
          (x, z, manual) => {
            camera.rotation.set(-0.522, 0, 0, "YXZ");
            camera.position.set(x, 2.28, z - 0.33 + 1.51);
            onMove(x, z, manual);
          },
          ticket,
          decodeLook(ticket?.character) ?? look,
        );
      else if (mode === "flight")
        flight = createFlightPreview(scene);
      else
        scene.add(createEquipment());
    }
    canvas.addEventListener("webglcontextlost", pause);
    canvas.addEventListener("webglcontextrestored", restore);
    document.addEventListener("visibilitychange", resize);
    window.addEventListener("resize", resize);
    observer.observe(canvas);
    restore();
    return {
      flight,
      practice,
      weather(mode) {
        environment?.change(mode);
        renderer.shadowMap.needsUpdate = true;
      },
      pose(stance) {
        studio?.pose(stance);
        if (studio && focused && orbit) {
          const offset = studio.focus().sub(orbit.target);
          camera.position.add(offset);
          orbit.target.add(offset);
          orbit.update();
        }
        renderer.shadowMap.needsUpdate = true;
      },
      skeleton: (visible) => studio?.skeleton(visible),
      overhead() {
        if (!orbit)
          return;
        camera.position.set(0.1, 4.25, 0);
        orbit.update();
      },
      focus() {
        if (!studio || !orbit)
          return;
        focused = true;
        orbit.target.copy(studio.focus());
        camera.position.copy(orbit.target);
        camera.position.z += 1.08;
        orbit.update();
      },
      reset() {
        focused = false;
        orbit?.reset();
      },
      setStill(value) {
        if (still === value)
          return;
        still = value;
        previous = undefined;
        if (!still && frame === undefined)
          resize();
      },
      suspend() {
        // A pending ResizeObserver callback must not restart a fading court.
        suspended = true;
        pause();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
