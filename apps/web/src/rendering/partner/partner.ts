import { BLADE, type PartnerBody, type Training } from "@table-tennis/game";
import { Group, SkinnedMesh, type Object3D } from "three";

import { contactShadow } from "../court/contact-shadow";
import { disposeModel, softShadow } from "../court/model";
import { paddleModel, poseBlade } from "../court/paddle";
import type { DrawPartner } from "../court/practice";

import { createActor, type PoseActor } from "./actor";
import { createBody } from "./body";
import type { HomeView } from "./home";

async function loadPartner(parent: Group, home: HomeView): Promise<
  { body: PartnerBody; pose: PoseActor } | undefined
> {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  if (!parent.parent)
    return;
  const url = new URL("./partner.glb", import.meta.url);
  const { scene, animations } = await new GLTFLoader().loadAsync(url.href);
  if (!parent.parent) {
    disposeModel(scene);
    return;
  }
  const act = createActor(scene, animations);
  // Multiple garments share one skeleton. Avoid recomputing a skinned
  // bounding sphere for each small mesh every time the player moves.
  scene.traverse((part) => {
    if (part instanceof SkinnedMesh)
      part.frustumCulled = false;
  });
  home.attach(scene, animations);
  const floor = softShadow(1.35, 0.74);
  floor.material.opacity = 0.48;
  parent.add(scene, floor);
  const pose = (blade: Object3D, training: Training, age: number) => {
    act(blade, training, age);
    floor.position.set(scene.position.x, 0.001, scene.position.z);
  };
  return { pose, body: createBody(scene, act) };
}

export function createPartner(scene: Object3D, home: HomeView): DrawPartner {
  const group = new Group();
  scene.add(group);
  const blade = paddleModel(true);
  group.add(blade);
  const shadow = contactShadow(group, 0.22, 0.1, BLADE.radius);
  let pose: PoseActor | undefined;
  let last: Parameters<DrawPartner> | undefined;
  const draw: DrawPartner = (...frame) => {
    const [from, to, alpha, training, age] = frame;
    poseBlade(blade, from, to, alpha);
    if (pose)
      pose(blade, training, age);
    else
      last = frame;
    shadow(blade.position);
  };
  // The rally can already be paused at the toss when loading finishes.
  void loadPartner(group, home)
    .then((actor) => {
      pose = actor?.pose;
      draw.body = actor?.body;
      if (pose && last)
        draw(...last);
      last = undefined;
    })
    .catch((error: unknown) => console.warn("Partner model unavailable", error));
  return draw;
}
