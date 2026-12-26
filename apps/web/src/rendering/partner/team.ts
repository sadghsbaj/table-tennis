import {
  BLADE,
  createTraining,
  opposite,
  servingSeat,
  SIMULATION_HZ,
  type TeamActor,
  type TeamRally,
  type Training,
} from "@table-tennis/game";
import {
  Group,
  MathUtils,
  MeshStandardMaterial,
  SkinnedMesh,
  Vector3,
  type AnimationClip,
  type Object3D,
} from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";

import { contactShadow } from "../court/contact-shadow";
import { disposeModel, softShadow } from "../court/model";
import { paddleModel, poseBlade } from "../court/paddle";
import type { Gaze } from "../court/practice";

import { createActor, type PoseActor } from "./actor";

export type DrawTeam = (team: TeamRally, age: number, alpha: number, gaze: Gaze) => void;

type Slot = "mate" | "left" | "right";
const uniforms = {
  mate: { Team: 0x1265b8, Sea: 0x58caff, Coral: 0xdaf6ff, Hair: 0x493227 },
  left: { Team: 0xc13e29, Sea: 0xffb451, Coral: 0xffaf35, Hair: 0x1e2334 },
  right: { Team: 0xc13e29, Sea: 0xffb451, Coral: 0xffaf35, Hair: 0x874934 },
};

// The three skeletons share geometry and textures. Only the near model
// needs transparent materials. Keep its blade opaque throughout.
function kit(model: Object3D, slot: Slot): MeshStandardMaterial[] {
  const materials = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  const colors: Record<string, number> = uniforms[slot];
  function dress(source: MeshStandardMaterial): MeshStandardMaterial {
    const shared = materials.get(source);
    if (shared)
      return shared;
    const material = source.clone();
    const color = colors[source.name];
    if (color !== undefined)
      material.color.setHex(color);
    if (slot === "mate") {
      material.transparent = true;
      material.depthWrite = true;
      material.forceSinglePass = true;
    }
    materials.set(source, material);
    return material;
  }
  model.traverse((part) => {
    if (!(part instanceof SkinnedMesh))
      return;
    part.frustumCulled = false;
    part.material = Array.isArray(part.material) ? part.material.map(dress) : dress(part.material);
  });
  return [...materials.values()];
}

export function teammateVisibility(team: TeamRally, ball: Vector3): number {
  const { x, z } = team.pair.local.player.position;
  const mate = team.mate.pose;
  const cameraZ = z + 1.18;
  const t = MathUtils.clamp((cameraZ - mate.z) / Math.max(0.01, cameraZ - ball.z), 0, 1);
  const ray = x + (ball.x - x) * t;
  const clearance = Math.min(Math.abs(mate.x - x), Math.abs(mate.x - ray));
  return MathUtils.smoothstep(clearance, 0.21, 0.53);
}

function animationServe(view: Training, actor: TeamActor, team: TeamRally, serves: boolean): void {
  view.service = serves ? team.service : undefined;
  const decision = team.decision;
  view.match = team.match;
  if (decision && team.match) {
    // Each rig treats itself as the bot when preparing the next toss.
    const next = servingSeat(team.match) === actor.id;
    view.match = { ...team.match, server: next ? "bot" : "player" };
    if (next && !serves && team.service)
      view.service = { ...team.service, server: "player" };
  }
}

export function teamAnimation(view: Training, actor: TeamActor, team: TeamRally): number {
  // Only the opening player uses the toss clip. Offset the other two
  // idle cycles while keeping all contact times on the same tick.
  const serves = team.service?.seat === actor.id;
  const offset = actor.opening || serves ? 0 : actor.home ? 244 : 317;
  animationServe(view, actor, team, serves);
  const decision = team.decision;
  view.decision = decision &&
    {
      at: decision.at + offset,
      winner: actor.home && decision.winner ? opposite(decision.winner) : decision.winner,
    };
  view.counter = actor.counter && { ...actor.counter, at: actor.counter.at + offset };
  view.age = team.age + offset;
  view.returns = team.returns;
  view.restartAt = team.restartAt + offset;
  view.partner = actor.blade;
  return offset;
}

class Player {
  readonly slot: Slot;
  readonly root = new Group();
  readonly blade;
  readonly shadow;
  readonly floor = softShadow(1.35, 0.74);
  readonly view = createTraining();
  readonly gaze = { eyes: new Vector3(), head: new Vector3() };
  private act?: PoseActor;
  private materials: MeshStandardMaterial[] = [];
  private opacity = 1;

  constructor(parent: Object3D, slot: Slot) {
    this.slot = slot;
    this.blade = paddleModel(true, slot === "mate");
    this.root.add(this.blade, this.floor);
    parent.add(this.root);
    this.shadow = contactShadow(parent, 0.22, 0.1, BLADE.radius);
    this.floor.material.opacity = 0.48;
    this.floor.visible = false;
  }

  bind(model: Object3D, animations: AnimationClip[]): void {
    this.materials = kit(model, this.slot);
    this.root.add(model);
    this.floor.visible = true;
    const act = createActor(model, animations);
    this.act = (blade, state, time, gaze) => {
      act(blade, state, time, gaze);
      this.floor.position.set(model.position.x, 0.001, model.position.z);
    };
  }

  private fade(team: TeamRally, ball: Vector3, alpha: number): void {
    const level = teammateVisibility(team, ball);
    this.opacity = Math.min(level, this.opacity + alpha);
    for (const material of this.materials)
      material.opacity = this.opacity;
    this.floor.material.opacity = 0.24 + 0.24 * this.opacity;
  }

  draw(team: TeamRally, age: number, alpha: number, gaze: Gaze, dt: number): void {
    const actor = team[this.slot];
    const x = MathUtils.lerp(actor.lastOrigin, actor.origin, alpha);
    // The IK solver works in the actor's own court frame. Apply the seat
    // transform only once the grip, hips and feet agree in that frame.
    this.root.position.set(0, 0, 0);
    this.root.rotation.y = 0;
    this.root.updateWorldMatrix(true, false);
    poseBlade(this.blade, actor.previous, actor.blade, alpha);
    if (this.act)
      this.animate(actor, team, age, x, gaze);
    if (actor.home)
      this.fade(team, gaze.eyes, dt * 6);
    this.root.position.set(x, 0, MathUtils.lerp(actor.lastRetreat, actor.retreat, alpha));
    this.root.rotation.y = actor.home ? Math.PI : 0;
    this.shadow(this.blade.getWorldPosition(new Vector3()));
  }

  private animate(actor: TeamActor, team: TeamRally, age: number, x: number, gaze: Gaze): void {
    const sign = actor.home ? -1 : 1;
    for (const key of ["eyes", "head"] as const) {
      const point = gaze[key];
      this.gaze[key].set((point.x - x) * sign, point.y, (point.z - actor.retreat) * sign);
    }
    const offset = teamAnimation(this.view, actor, team);
    this.act?.(this.blade, this.view, age + offset, this.gaze);
  }
}

export function createTeamView(scene: Object3D): DrawTeam {
  const root = new Group();
  scene.add(root);
  const players = [new Player(root, "mate"), new Player(root, "left"), new Player(root, "right")];
  let previous = -90;
  let last: Parameters<DrawTeam> | undefined;
  let loaded = false;
  const draw: DrawTeam = (team, age, alpha, gaze) => {
    if (!loaded)
      last = [team, age, alpha, gaze];
    const dt = age < previous ? 1 : (age - previous) / SIMULATION_HZ;
    for (const player of players)
      player.draw(team, age, alpha, gaze, dt);
    previous = age;
  };
  void import("three/addons/loaders/GLTFLoader.js")
    .then(async ({ GLTFLoader }) => {
      const asset = await new GLTFLoader().loadAsync(
        new URL("./partner.glb", import.meta.url).href,
      );
      if (!root.parent) {
        disposeModel(asset.scene);
        return;
      }
      for (const player of players)
        player.bind(clone(asset.scene), asset.animations);
      loaded = true;
      if (last)
        draw(...last);
      last = undefined;
    })
    .catch((error: unknown) => console.warn("Doubles models unavailable", error));
  return draw;
}
