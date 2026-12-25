import {
  createGameState,
  createRallyHand,
  createTraining,
  startMatch,
  stepTraining,
  stepTrainingHand,
  TABLE,
  TOSS_TICKS,
  type Difficulty,
  type PaddlePose,
  type PartnerBody,
  type TickInput,
  type Training,
} from "@table-tennis/game";
import { Box3, Quaternion, Texture, Vector3, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { expect, test } from "vitest";

import { paddleModel, poseBlade } from "../court/paddle";

import { createActor } from "./actor";
import { createBody } from "./body";
import { joint } from "./limb";
import rigUrl from "./partner.glb?url&inline";

// Load the shipped rig, clip channels and bind transforms. Only image
// decoding needs a browser and is covered by the WebGL scenario.
async function player(): Promise<
  {
    scene: Object3D;
    draw(training: Training, previous?: PaddlePose, alpha?: number): Vector3;
    palm: Object3D;
    body: PartnerBody;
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
    const at = training.counter?.at ??
      (training.service?.server === "player" ? Infinity : training.service?.at ?? 0);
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
  return { scene, draw, palm, body: createBody(scene, animate) };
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

test(
  "the serving hand releases behind the line and the live blade meets the falling ball",
  async () => {
    const { draw, palm } = await player();
    for (let turn = 0; turn < 6; turn++) {
      const match = createTraining("bot", turn);
      const at = match.service?.at ?? 0;
      let last = draw(match);
      while (match.age < at + 110) {
        if (match.age <= at - TOSS_TICKS)
          expect(palm.getWorldPosition(new Vector3()).distanceTo(match.ball.position)).toBeCloseTo(
            0.051,
            3,
          );
        const previous = match.partner;
        const hits = stepTraining(match);
        if (hits.some((hit) => hit.kind === "paddle"))
          draw(match, previous, 0.5);
        const position = draw(match);
        expect(position.distanceTo(last)).toBeLessThan(0.08);
        last = position;
      }
      expect(match.service?.phase).toBe("live");
    }
  },
);

function shot(tick: number, direction: number, power: number): TickInput {
  const short = power === 0;
  const swipe = short ? 168 : 171;
  const end = short ? 176 : 180;
  const start = power >= 120 ? 171 : 165;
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
    const { draw, scene, body } = await player();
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
      const hits = stepTraining(match, { from, to }, body);
      expect(hits.some((hit) => hit.kind === "body")).toBe(false);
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

test.each(
  ["Medium", "Hard"] as const,
)("the %s partner gets the blade in front of a deep drive", async (difficulty: Difficulty) => {
  const { draw, body } = await player();
  const match = createTraining(undefined, 0, startMatch({ difficulty, first: "bot" }));
  if (!match.service)
    throw new Error("Missing match serve");
  match.age = 240;
  match.service.phase = "live";
  match.bounced = true;
  const seat = createGameState("singles").home.at(0);
  if (!seat)
    throw new Error("Missing player");
  const hand = createRallyHand(seat);
  const hits: string[] = [];
  // Replay the incoming ball immediately before the fast central drive.
  const feed = createTraining();
  for (let i = 0; i < 170; i++) {
    const from = hand.blade;
    const to = stepTrainingHand(feed, hand, seat, { block: true }, shot(i, 0, 140));
    stepTraining(feed, { from, to });
  }
  match.ball = feed.ball;
  let previous = draw(match);
  for (let tick = 170; tick < 290; tick++) {
    const from = hand.blade;
    const to = stepTrainingHand(match, hand, seat, { block: true }, shot(tick, 0, 140));
    const before = match.partner;
    for (const hit of stepTraining(match, { from, to }, body)) {
      hits.push(hit.kind);
      if (hit.kind === "paddle" && hit.outgoing.velocity.z > 0)
        draw(match, before, 0.5);
    }
    const position = draw(match);
    expect(position.distanceTo(previous)).toBeLessThan(0.08);
    previous = position;
  }
  expect(hits).toEqual(["paddle", "table", "paddle", "table"]);
  expect(match.outcome).toBeUndefined();
});

test.each([
  { power: 140, part: "torso", outcome: "Winner", count: 1 },
  { power: 200, part: "leg", outcome: "Long", count: 0 },
])("a central drive hits the $part without awarding another return", async (
  { power, part, outcome, count }: { power: number; part: string; outcome: string; count: number },
) => {
  const { body } = await player();
  const match = createTraining();
  const receiver = createGameState("singles").home[0];
  if (!receiver)
    throw new Error("Missing practice player");
  const hand = createRallyHand(receiver);
  let restart: number | undefined;
  let rebounded = false;
  for (let tick = 0; tick < 330 && match.feed === 1; tick++) {
    const from = hand.blade;
    const to = stepTrainingHand(match, hand, receiver, { block: true }, shot(tick, 0, power));
    const hits = stepTraining(match, { from, to }, body);
    if (match.feed > 1)
      break;
    const hit = hits.find((item) => item.kind === "body");
    if (hit && restart === undefined) {
      expect(hit.part).toBe(part);
      expect(hit.outgoing.velocity.z).toBeGreaterThan(hit.incoming.velocity.z);
      restart = match.restartAt;
    }
    if (restart === undefined)
      continue;
    rebounded ||= hits.some((item) => item.kind === "table");
    expect(match.returns).toBe(count);
    expect(match.outcome).toBe(outcome);
    expect(match.restartAt).toBe(restart);
  }
  expect(restart).toBeDefined();
  if (outcome === "Long")
    expect(rebounded).toBe(true);
  expect(match.feed).toBe(2);
  expect(match.best).toBe(count);
});

test("the ready pose covers the visible partner and leaves space beside the head", async () => {
  const { body } = await player();
  function target(x: number, y: number): string | undefined {
    const match = createTraining();
    match.age = 90;
    match.struck = true;
    match.ball.position = { x, y, z: -1.22 };
    match.ball.velocity = { x: 0, y: 0, z: -12 };
    for (let tick = 0; tick < 8; tick++) {
      const hit = stepTraining(match, undefined, body).find((contact) => contact.kind === "body");
      if (hit)
        return hit.part;
    }
  }
  expect(target(-0.055, 1.53)).toBe("head");
  expect(target(0.13, 1.53)).toBeUndefined();
  expect(target(-0.30, 1.22)).toBe("arm");
  expect(target(0.27, 1.17)).toBe("hand");
  expect(target(-0.055, 1.2)).toBe("torso");
  expect(target(0.24, 0.05)).toBe("foot");
});
