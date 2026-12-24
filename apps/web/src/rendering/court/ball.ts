import { BALL, TABLE } from "@table-tennis/game";
import {
  BackSide,
  GreaterDepth,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  type Object3D,
  type Vector3,
} from "three";

import { finish, paint, softShadow } from "./model";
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
  surface.emissive.setHex(0xc0a590);
  surface.emissiveMap = surface.map;
  const ball = new Mesh(new SphereGeometry(BALL.radius, 36, 24), surface);
  const rim = new Mesh(ball.geometry, new MeshBasicMaterial({ color: 0xfff9df, side: BackSide }));
  rim.scale.setScalar(1.18);
  ball.add(rim);
  return ball;
}

// The practice camera sees the blade in front of the home half. GreaterDepth
// alone would also reveal a long ball through the deck or the net.
function showThroughBlade(ball: Mesh): Mesh {
  const marker = new Mesh(
    ball.geometry,
    new MeshBasicMaterial({
      color: 0xffdf96,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      depthFunc: GreaterDepth,
    }),
  );
  marker.scale.setScalar(1.02);
  ball.add(marker);
  return marker;
}

export function createCourtBall(parent: Object3D, revealOccluded = false): (
  path: Pick<FlightPath, "samples">,
  time: number,
) => Vector3 {
  const ball = markedBall();
  const marker = revealOccluded ? showThroughBlade(ball) : undefined;
  const shadow = softShadow(0.085, 0.085);
  parent.add(ball, shadow);
  return (path, time) => {
    sampleFlight(path, time, ball.position, ball.quaternion);
    const { x, y, z } = ball.position;
    ball.visible = y > BALL.radius;
    if (marker)
      marker.visible = z > BALL.radius && y > TABLE.height + BALL.radius;
    shadow.visible = y > TABLE.height &&
      Math.abs(z) < TABLE.length / 2 &&
      Math.abs(x) < TABLE.width / 2;
    if (shadow.visible) {
      shadow.position.set(x, TABLE.height + 0.0006, z);
      shadow.scale.setScalar(1 + (y - TABLE.height - BALL.radius) * 2);
      shadow.material.opacity = 0.76 / shadow.scale.x;
    }
    return ball.position;
  };
}
