import { BALL } from "@table-tennis/game";
import {
  BackSide,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  type Object3D,
  type Vector3,
} from "three";

import { contactShadow } from "./contact-shadow";
import { finish, paint } from "./model";
import { sampleFlight, type FlightPath } from "./trajectory";

function markedBall(): Mesh {
  const surface = finish(0xffffff);
  surface.map = paint(512, 256, (ctx) => {
    ctx.fillStyle = "#ff7315";
    ctx.fillRect(0, 0, 512, 256);
    // An asymmetric training mark makes the direction of rotation visible on replay.
    for (const x of [0, 128, 256, 384, 512]) {
      ctx.fillStyle = "#1a3450";
      ctx.beginPath();
      ctx.arc(x, 128, 23, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = "#fff9df";
      ctx.fillRect(x - 10, 52, 20, 42);
    }
  });
  surface.emissive.setHex(0x9b7756);
  surface.emissiveMap = surface.map;
  const ball = new Mesh(new SphereGeometry(BALL.radius, 36, 24), surface);
  const rim = new Mesh(ball.geometry, new MeshBasicMaterial({ color: 0xfff9df, side: BackSide }));
  rim.scale.setScalar(1.12);
  ball.add(rim);
  return ball;
}

export function createCourtBall(parent: Object3D): (
  path: Pick<FlightPath, "samples">,
  time: number,
) => Vector3 {
  const ball = markedBall();
  const shadow = contactShadow(parent, 0.086, 0.086, BALL.radius);
  parent.add(ball);
  return (path, time) => {
    sampleFlight(path, time, ball.position, ball.quaternion);
    ball.visible = ball.position.y > BALL.radius;
    shadow(ball.position);
    return ball.position;
  };
}
