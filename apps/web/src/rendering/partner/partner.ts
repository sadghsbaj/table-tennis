import { BLADE, type PartnerBody } from "@table-tennis/game";
import { Group, SkinnedMesh, type Object3D } from "three";

import { contactShadow } from "../court/contact-shadow";
import { disposeModel, softShadow } from "../court/model";
import { paddleModel, poseBlade } from "../court/paddle";
import type { DrawPartner } from "../court/practice";

import { createActor, type PoseActor } from "./actor";
import { createBody } from "./body";

async function loadPartner(parent: Group): Promise<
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
  const floor = softShadow(1.35, 0.74);
  floor.material.opacity = 0.48;
  parent.add(scene, floor);
  const pose: PoseActor = (blade, training, age, gaze) => {
    act(blade, training, age, gaze);
    floor.position.set(scene.position.x, 0.001, scene.position.z);
  };
  return { pose, body: createBody(scene, act) };
}

type Partner = DrawPartner<Parameters<PoseActor>[1]>;

export function createPartner(scene: Object3D, blue = false): Partner {
  const group = new Group();
  scene.add(group);
  const blade = paddleModel(true, blue);
  group.add(blade);
  const shadow = contactShadow(group, 0.22, 0.1, BLADE.radius);
  let pose: PoseActor | undefined;
  let last: Parameters<Partner> | undefined;
  const draw: Partner = (...frame) => {
    const [from, to, alpha, training, age, gaze] = frame;
    poseBlade(blade, from, to, alpha);
    if (pose)
      pose(blade, training, age, gaze);
    else
      last = frame;
    shadow(blade.position);
  };
  // The rally can already be paused at the toss when loading finishes.
  void loadPartner(group)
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
