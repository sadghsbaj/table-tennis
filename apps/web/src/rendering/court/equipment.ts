import { BALL, TABLE } from "@table-tennis/game";
import { Group, Mesh, SphereGeometry } from "three";

import { box, cylinder, finish } from "./model";

export function createRacket(): Group {
  const racket = new Group();
  const wood = finish(0xffcb89);
  const grip = finish(0x243450);
  cylinder(racket, grip, 0.078, 0.004, [0, 0.002, 0]);
  cylinder(racket, wood, 0.079, 0.008, [0, 0.008, 0]);
  cylinder(racket, finish(0xf33136), 0.078, 0.005, [0, 0.0145, 0]);
  box(racket, wood, [0.032, 0.022, 0.115], [0, 0.011, 0.119], 0.005);
  box(racket, grip, [0.026, 0.024, 0.112], [0, 0.012, 0.119], 0.005);
  box(racket, wood, [0.006, 0.002, 0.102], [0, 0.024, 0.119]);
  return racket;
}

// Removable still life for scale. This never changes the simulated ball.
export function createEquipment(): Group {
  const props = new Group();
  const racket = createRacket();
  racket.position.set(0.27, TABLE.height + 0.0004, 0.89);
  racket.rotation.y = 1.9;
  const ball = new Mesh(new SphereGeometry(BALL.radius, 36, 24), finish(0xff8b21));
  ball.position.set(0.16, TABLE.height + BALL.radius, 0.96);
  ball.castShadow = true;
  props.add(racket, ball);
  return props;
}
