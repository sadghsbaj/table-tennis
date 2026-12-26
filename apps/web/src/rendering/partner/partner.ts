import { BLADE, defaultLook, type Appearance, type PartnerBody } from "@table-tennis/game";
import { Group, type Object3D } from "three";

import { contactShadow } from "../court/contact-shadow";
import { disposeModel, softShadow } from "../court/model";
import { paddleModel, poseBlade } from "../court/paddle";
import type { DrawPartner } from "../court/practice";

import { createActor, type PoseActor } from "./actor";
import { createBody } from "./body";
import { loadFigure, outfit } from "./figure";

async function loadPartner(parent: Group, look: Appearance): Promise<
  { body: PartnerBody; pose: PoseActor } | undefined
> {
  const { scene, animations } = await loadFigure(look.body, look.hair);
  if (!parent.parent) {
    disposeModel(scene);
    return;
  }
  outfit(scene).change(look);
  const act = createActor(scene, animations);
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

export function createPartner(scene: Object3D, look: Appearance = defaultLook): Partner {
  const group = new Group();
  scene.add(group);
  const blade = paddleModel(true, false, look.paddle);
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
  void loadPartner(group, look)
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
