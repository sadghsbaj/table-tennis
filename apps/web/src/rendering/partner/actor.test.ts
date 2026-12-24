import {
  createGameState,
  createRallyHand,
  createTraining,
  stepTraining,
  stepTrainingHand,
  TABLE,
  type PaddlePose,
  type TickInput,
  type Training,
} from "@table-tennis/game";
import { Box3, Quaternion, Texture, Vector3, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { expect, test } from "vitest";

import { paddleModel, poseBlade } from "../court/paddle";

import { createActor } from "./actor";
import { joint } from "./limb";
import rigUrl from "./partner.glb?url&inline";

// Load the shipped rig, clip channels and bind transforms. Only image
// decoding needs a browser and is covered by the WebGL scenario.
async function player(): Promise<
  {
    scene: Object3D;
    draw(training: Training, previous?: PaddlePose, alpha?: number): Vector3;
    palm: Object3D;
  }
> {
  const loader = new GLTFLoader();
  loader.register(
    () => ({
      name: "TestTextures",
      loadTexture: () => Promise.resolve(new Texture()),
    }),
  );
  const file = await (await fetch(rigUrl)).arrayBuffer();
  const { scene, animations } = await loader.parseAsync(file, "");
  const animate = createActor(scene, animations);
  const blade = paddleModel(true);
  const bounds = new Box3();
  const socket = joint(scene, "Paddle");
  const palm = joint(scene, "middle_01_l");
  const draw = (training: Training, previous = training.partner, alpha = 1): Vector3 => {
    poseBlade(blade, previous, training.partner, alpha);
    const age = training.age - 1 + alpha;
    const at = training.counter?.at ?? 0;
    const position = blade.position.clone();
    const orientation = blade.quaternion.clone();
    animate(blade, training, age);
    if (Math.abs(age - at) <= 4) {
      expect(blade.position.distanceTo(position)).toBeLessThan(0.0001);
      expect(blade.quaternion.angleTo(orientation)).toBeLessThan(0.001);
    }
    // A low wind-up is legal behind the end line. Check the actual grip
    // and rubber as soon as any of the paddle reaches over the table.
    bounds.setFromObject(blade, true);
    if (bounds.max.z > -TABLE.length / 2)
      expect(bounds.min.y).toBeGreaterThan(TABLE.height);
    const face = socket.getWorldQuaternion(new Quaternion()).normalize();
    expect(face.angleTo(blade.quaternion)).toBeLessThan(0.001);
    const grip = socket.localToWorld(new Vector3(0, 0.047, 0));
    expect(grip.distanceTo(blade.position)).toBeLessThan(0.0001);
    return blade.position.clone();
  };
  return { scene, draw, palm };
}

test("the palm presents the real ball and the opening swing meets it", async () => {
  const { draw, palm } = await player();
  const match = createTraining();
  const start = draw(match);
  expect(palm.getWorldPosition(new Vector3()).distanceTo(match.ball.position)).toBeCloseTo(
    0.051,
    3,
  );
  while (match.age < 0) {
    stepTraining(match);
    draw(match);
  }
  expect(draw(match).distanceTo(match.partner.position)).toBeLessThan(0.0001);
  expect(draw(createTraining()).distanceTo(start)).toBeLessThan(0.0001);
});

function shot(tick: number, direction: number, power: number): TickInput {
  const short = power === 0;
  const swipe = short ? 168 : 171;
  const end = short ? 176 : 180;
  const start = power === 120 ? 171 : 165;
  const pace = tick >= start && tick < start + 24 ? power : 0;
  return {
    movement: { right: 0, forward: 0 },
    primary: { held: false, pressed: false, released: false },
    paddle: {
      right: tick >= swipe && tick < end ? direction * (short ? 8 : 16) : 0,
      forward: short ? 0 : tick === 1 ? -110 : pace,
    },
  };
}

test.each([
  { direction: -1, power: 0 },
  { direction: 1, power: 0 },
  { direction: -1, power: 32 },
  { direction: 1, power: 32 },
  { direction: -1, power: 120 },
  { direction: 1, power: 120 },
])(
  "meet the live ball at the half tick and recover smoothly ($direction, power $power)",
  async ({ direction, power }: { direction: number; power: number }) => {
    const { draw, scene } = await player();
    const head = joint(scene, "Head");
    const hips = joint(scene, "pelvis");
    const match = createTraining();
    const receiver = createGameState("singles").home[0];
    if (!receiver)
      throw new Error("Missing practice player");
    const hand = createRallyHand(receiver);
    let previous = draw(match);
    let impact = false;
    for (let tick = 0; tick < 350; tick++) {
      const from = hand.blade;
      const to = stepTrainingHand(
        match,
        hand,
        receiver,
        { block: true },
        shot(tick, direction, power),
      );
      const before = match.partner;
      stepTraining(match, { from, to });
      if (match.counter?.at === match.age - 0.5) {
        const contact = draw(match, before, 0.5);
        expect(contact.distanceTo(match.counter.contact.position)).toBeLessThan(0.0001);
        expect(contact.x * direction).toBeGreaterThan(power === 120 ? 0.55 : 0.8);
        // A forehand can reach about 60 cm from the body without a shuffle.
        const lateralReach = Math.abs(head.getWorldPosition(new Vector3()).x - contact.x);
        expect(lateralReach).toBeLessThan(0.65);
        expect(hips.getWorldPosition(new Vector3()).z).toBeLessThan(-TABLE.length / 2 - 0.16);
        expect(draw(match, before, 0.5).distanceTo(contact)).toBeLessThan(0.0001);
        impact = true;
      }
      const blade = draw(match);
      expect(blade.distanceTo(previous)).toBeLessThan(power === 120 ? 0.08 : 0.065);
      previous = blade;
    }
    expect(impact).toBe(true);
    expect(match.returns).toBe(1);
  },
);
