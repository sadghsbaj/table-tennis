import {
  BLADE,
  createDuel,
  createGameState,
  createRallyHand,
  createTeamMatch,
  createTeamRally,
  createTraining,
  defaultLook,
  DuelOpponent,
  duelPose,
  SIMULATION_HZ,
  startMatch,
  stepDuel,
  stepTeamRally,
  stepTraining,
  stepTrainingHand,
  styles,
  TABLE,
  teamHand,
  TOSS_TICKS,
  unpackInput,
  type Appearance,
  type Difficulty,
  type PaddlePose,
  type PartnerBody,
  type TickInput,
  type Training,
} from "@table-tennis/game";
import {
  Box3,
  Line3,
  Matrix4,
  Quaternion,
  SkinnedMesh,
  Texture,
  Vector3,
  type Object3D,
} from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { expect, test } from "vitest";

import { paddleModel, poseBlade } from "../court/paddle";

import { createActor } from "./actor";
import { createBody } from "./body";
import { fitHair, outfit } from "./figure";
import hairUrl from "./hair.glb?url&inline";
import { joint } from "./limb";
import femaleUrl from "./partner-female.glb?url&inline";
import rigUrl from "./partner.glb?url&inline";
import { gripPose, RemoteMotion } from "./remote";
import { teamAnimation, teammateVisibility } from "./team";

// Load the shipped rig, clip channels and bind transforms. Only image
// decoding needs a browser and is covered by the WebGL scenario.
async function parse(url: string): Promise<GLTF> {
  const loader = new GLTFLoader();
  loader.register(
    () => ({
      name: "TestTextures",
      loadTexture: () => Promise.resolve(new Texture()),
    }),
  );
  const file = await (await fetch(url)).arrayBuffer();
  return loader.parseAsync(file, "");
}

type Body = Appearance["body"];
async function loadRig(body: Body = "Male"): Promise<GLTF> {
  const rig = await parse(body === "Male" ? rigUrl : femaleUrl);
  const cuts = await parse(hairUrl);
  fitHair(rig.scene, cuts.scene, body);
  return rig;
}

test.each(styles.body)("%s keeps the built-in cut on court without the extra hairstyles", async (
  body,
) => {
  const { scene } = await parse(body === "Male" ? rigUrl : femaleUrl);
  fitHair(scene, undefined, body);
  const kit = outfit(scene);
  kit.change({ ...defaultLook, body, hair: "Bob", shade: "Copper" });
  expect(joint(scene, body === "Male" ? "Parted" : "Buns").visible).toBe(true);
  expect(kit.materials.find((m) => m.name === "Hair")?.color.getHex()).toBe(0xa74323);
});

test.each(styles.body)("%s styles are cosmetic and keep the original grip and skeleton", async (
  body,
) => {
  const { scene, animations } = await loadRig(body);
  const socket = joint(scene, "Paddle");
  const kit = outfit(scene);
  const before = socket.getWorldPosition(new Vector3());
  expect(animations.map((a) => a.name)).toContain("17 Ready");
  for (const hair of styles.hair) {
    kit.change({ ...defaultLook, body, hair, kit: "Ocean", eyes: "Green" });
    expect(joint(scene, hair).visible).toBe(true);
    expect(socket.getWorldPosition(new Vector3())).toEqual(before);
    for (const other of styles.hair) {
      const undercut = body === "Female" && hair === "Parted" && other === "Crop";
      if (other !== hair && !undercut)
        expect(joint(scene, other).visible).toBe(false);
    }
  }
  expect(kit.materials.find((m) => m.name === "Team")?.color.getHex()).toBe(0x246ed9);
});

async function player(body: Body = "Male"): Promise<
  {
    scene: Object3D;
    draw(training: Training, previous?: PaddlePose, alpha?: number): Vector3;
    palm: Object3D;
    body: PartnerBody;
  }
> {
  const { scene, animations } = await loadRig(body);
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

test.each(styles.body)("%s palm presents the real ball and the opening swing meets it", async (
  body,
) => {
  const { draw, palm } = await player(body);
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

test.each(styles.body)(
  "%s serving hand releases behind the line and the live blade meets the falling ball",
  async (body) => {
    const { draw, palm } = await player(body);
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

const returns = styles.body.flatMap(
  (rig) => [-1, 1].flatMap((direction) => [0, 32, 120].map((power) => ({ rig, direction, power }))),
);
test.each(returns)(
  "$rig meets the live ball at the half tick and recovers smoothly ($direction, power $power)",
  async ({ rig, direction, power }) => {
    const { draw, scene, body } = await player(rig);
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

test.each(styles.body)("%s body follows the ready pose and leaves space beside the head", async (
  rig,
) => {
  const { body } = await player(rig);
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
  // The free hand sits further in on the narrower frame.
  const palm = rig === "Male" ? target(0.27, 1.17) : target(0.21, 1.13);
  expect(palm).toBe("hand");
  expect(target(-0.055, 1.2)).toBe("torso");
  expect(target(0.24, 0.05)).toBe("foot");
});

test.each(styles.body)("%s eyes track the ball without moving a collision capsule", async (rig) => {
  const { scene, body, draw } = await player(rig);
  const state = createTraining("player");
  state.age = 95;
  const head = joint(scene, "Head");
  const eye = joint(scene, "eye_l");
  const look = (x: number): number[] => {
    state.ball.position = { x, y: 1.04, z: -0.75 };
    draw(state);
    const gaze = new Vector3(0, 1, 0).applyQuaternion(eye.getWorldQuaternion(new Quaternion()));
    return [head.getWorldDirection(new Vector3()).x, gaze.x];
  };
  const capsules = (): number[][] =>
    body(state, { ...state.partner }).map(
      ({ to }) => [to.a.x, to.a.y, to.a.z, to.b.x, to.b.y, to.b.z],
    );
  const left = look(-0.75);
  const reference = capsules();
  const right = look(0.75);
  expect(right.every((value) => value > 0.3)).toBe(true);
  expect(left.every((value) => value < -0.3)).toBe(true);
  expect(capsules()).toEqual(reference);
  expect(look(-0.75)).toEqual(left);
});

test("breathing moves the chest while the feet stay planted", async () => {
  const { scene, draw } = await player();
  const state = createTraining("player");
  const chest = joint(scene, "spine_03");
  const foot = joint(scene, "foot_l");
  state.age = 70;
  draw(state);
  const before = chest.quaternion.clone();
  const at = foot.getWorldPosition(new Vector3());
  state.age = 217;
  draw(state);
  expect(before.angleTo(chest.quaternion)).toBeGreaterThan(0.02);
  expect(at.distanceTo(foot.getWorldPosition(new Vector3()))).toBeLessThan(0.01);
});

test("the free hand rises on a win, relaxes on a loss and stays neutral on a let", async () => {
  const { scene, draw } = await player();
  const state = createTraining(undefined, 0, startMatch({ difficulty: "Hard", first: "player" }));
  const wrist = joint(scene, "hand_l");
  const head = joint(scene, "Head");
  state.age = 300;
  state.restartAt = 378;
  const outcome = (winner: "player" | "bot" | undefined): { height: number; pitch: number } => {
    state.decision = { at: 240, winner };
    draw(state);
    return {
      height: wrist.getWorldPosition(new Vector3()).y,
      pitch: head.getWorldDirection(new Vector3()).y,
    };
  };
  const neutral = outcome(undefined);
  const win = outcome("bot");
  const loss = outcome("player");
  expect(win.height).toBeGreaterThan(neutral.height + 0.09);
  expect(loss.height).toBeLessThan(neutral.height - 0.05);
  expect(loss.pitch).toBeLessThan(neutral.pitch - 0.13);
  expect(outcome(undefined)).toEqual(neutral);
  expect(outcome("bot")).toEqual(win);
});

test("the partner looks down at the next feed before the ball resets", async () => {
  const { scene, draw } = await player();
  const state = createTraining();
  const head = joint(scene, "Head");
  while (!state.outcome && state.age < 250)
    stepTraining(state);
  expect(state.outcome).toBe("Miss");
  while (state.age < state.restartAt)
    stepTraining(state);
  draw(state);
  const before = head.getWorldDirection(new Vector3());
  stepTraining(state);
  draw(state);
  expect(before.angleTo(head.getWorldDirection(new Vector3()))).toBeLessThan(0.02);
});

test("all three doubles grips meet the simulated ball at sub-tick contact", async () => {
  const team = createTeamRally();
  const rigs = new Map([
    ["away:1", await player()],
    ["away:2", await player("Female")],
    ["home:2", await player("Female")],
  ]);
  const view = createTraining();
  const seen = new Set<string>();
  for (let t = 0; t < 3600 && seen.size < 3; t++) {
    const from = team.pair.local.hand.blade;
    const to = teamHand(
      team,
      { block: true },
      {
        movement: { right: 0, forward: 0 },
        paddle: { right: 0, forward: 0 },
        primary: { pressed: false, released: false, held: false },
      },
    );
    const hit = stepTeamRally(team, { from, to }).find((event) => event.kind === "paddle");
    if (hit?.kind !== "paddle" || !hit.seat || hit.offset > 0.1 || hit.seat === "home:1")
      continue;
    const actor = [team.left, team.right, team.mate].find((slot) => slot.id === hit.seat);
    const rig = rigs.get(hit.seat);
    if (!actor || !rig)
      throw new Error("Missing doubles rig");
    teamAnimation(view, actor, team);
    const alpha = hit.time * SIMULATION_HZ;
    const blade = rig.draw(view, actor.previous, alpha);
    if (actor.home)
      blade.applyAxisAngle(new Vector3(0, 1, 0), Math.PI);
    blade.x += actor.lastOrigin + alpha * (actor.origin - actor.lastOrigin);
    blade.z += actor.lastRetreat + alpha * (actor.retreat - actor.lastRetreat);
    expect(blade.distanceTo(hit.incoming.position)).toBeLessThan(0.035);
    const pelvis = joint(rig.scene, "pelvis").getWorldPosition(new Vector3());
    const sign = actor.home ? -1 : 1;
    const dx = actor.origin + pelvis.x * sign - actor.pose.x;
    const dz = actor.retreat + pelvis.z * sign - actor.pose.z;
    expect(Math.hypot(dx, dz)).toBeLessThan(0.158);
    seen.add(actor.id);
  }
  expect(seen.size).toBe(3);
});

test("the near player yields the camera and the sightline to the ball", () => {
  const team = createTeamRally();
  const x = team.localPose.x;
  const ball = new Vector3(x, 1, 0);
  expect(teammateVisibility(team, ball)).toBe(1);
  team.mate.pose.x = x + 0.35;
  const partial = teammateVisibility(team, ball);
  expect(partial).toBeGreaterThan(0);
  expect(partial).toBeLessThan(1);
  ball.x = 0.53;
  expect(teammateVisibility(team, ball)).toBe(0);
  team.mate.pose.x = x;
  expect(teammateVisibility(team, ball)).toBe(0);
});

test(
  "the serving bot presents the toss in its palm and strikes it from each doubles seat",
  async () => {
    const rig = await player();
    const view = createTraining();
    for (const point of [2, 4, 6]) {
      const score = startMatch({ difficulty: "Medium", first: "player" });
      score.player = point;
      score.server = point === 4 ? "player" : "bot";
      const team = createTeamMatch(score);
      const actor = [team.left, team.mate, team.right].find(
        (slot) => slot.id === team.service?.seat,
      );
      if (!actor)
        throw new Error("Missing doubles server");
      expect(teamAnimation(view, actor, team)).toBe(0);
      rig.draw(view);
      const ball = new Vector3().copy(team.ball.position);
      ball.x -= actor.origin;
      if (actor.home)
        ball.applyAxisAngle(new Vector3(0, 1, 0), Math.PI);
      expect(rig.palm.getWorldPosition(new Vector3()).distanceTo(ball)).toBeCloseTo(0.051, 3);
      const blade = team.localPose.blade;
      const at = team.service?.at ?? 0;
      while (team.age < at)
        stepTeamRally(team, { from: blade, to: blade });
      teamAnimation(view, actor, team);
      const contact = rig.draw(view, actor.previous, 0.5);
      expect(contact.distanceTo(ball)).toBeLessThan(0.036);
      expect(team.service?.phase).toBe("first");
    }
  },
);

// Check the animated shirt in blade-local coordinates. A perfect wrist
// attachment alone cannot tell us whether the paddle cuts into the torso.
function jerseyClearance(scene: Object3D, blade: Object3D): number {
  scene.updateMatrixWorld(true);
  blade.updateMatrixWorld(true);
  const inverse = blade.matrixWorld.clone().invert();
  const point = new Vector3();
  let closest = Infinity;
  scene.traverse((part) => {
    if (!(part instanceof SkinnedMesh) || !part.name.startsWith("Match_jersey"))
      return;
    const transform = new Matrix4().multiplyMatrices(inverse, part.matrixWorld);
    for (let i = 0; i < part.geometry.getAttribute("position").count; i++) {
      const { x, y, z } = part.getVertexPosition(i, point).applyMatrix4(transform);
      const face = Math.max(
        Math.abs(z) - BLADE.thickness / 2 - BLADE.rubberThickness,
        Math.hypot(x, y / BLADE.stretch) - BLADE.radius,
      );
      const handle = Math.max(Math.abs(y + 0.12) - 0.055, Math.hypot(x, z) - 0.018);
      closest = Math.min(closest, face, handle);
    }
  });
  expect(Number.isFinite(closest)).toBe(true);
  return closest;
}

test.each(
  styles.body,
)("%s remote grip follows the live blade through the toss, contact and recovery", async (body) => {
  const { scene, animations } = await loadRig(body);
  const act = createActor(scene, animations);
  const paddle = paddleModel(true, true);
  const socket = joint(scene, "Paddle");
  const palm = joint(scene, "middle_01_l");
  const head = joint(scene, "Head");
  const game = createDuel();
  const motion = new RemoteMotion(game);
  const first = new DuelOpponent();
  const second = new DuelOpponent();
  let previous: Vector3 | undefined;
  let jump = 0;
  let grip = 0;
  let hand = 0;
  let swings = 0;
  for (let tick = 0; tick < 960; tick++) {
    const pose = gripPose(duelPose(game.away).blade);
    poseBlade(paddle, pose, pose, 1);
    act(paddle, motion, motion.time(1));
    if (tick >= 80 && tick <= 165 && tick % 3 === 0)
      expect(jerseyClearance(scene, paddle)).toBeGreaterThan(0.005);
    const centre = socket.localToWorld(new Vector3(0, 0.047, 0));
    grip = Math.max(grip, centre.distanceTo(pose.position));
    if (game.service.phase === "ready") {
      const expected = new Vector3().copy(game.ball.position);
      expected.y -= 0.051;
      hand = Math.max(hand, palm.getWorldPosition(new Vector3()).distanceTo(expected));
    }
    const now = head.getWorldPosition(new Vector3());
    if (previous)
      jump = Math.max(jump, now.distanceTo(previous));
    previous = now;
    const contacts = stepDuel(
      game,
      { home: first.sample(game, "home"), away: second.sample(game, "away") },
    );
    motion.update(game.age, contacts);
    if (contacts.some((hit) => hit.kind === "paddle" && hit.seat === "away:1"))
      swings++;
  }
  expect(swings).toBeGreaterThan(4);
  expect(grip).toBeLessThan(0.001);
  expect(hand).toBeLessThan(0.003);
  expect(jump).toBeLessThan(0.035);
});

test.each(
  styles.body,
)("%s remote steps and face changes preserve the handle and both rubber planes", async (body) => {
  const { scene, animations } = await loadRig(body);
  const act = createActor(scene, animations);
  const blade = paddleModel(true, true);
  const reference = paddleModel(false, true);
  const socket = joint(scene, "Paddle");
  const head = joint(scene, "Head");
  const game = createDuel("home");
  const motion = new RemoteMotion(game);
  let previous: Vector3 | undefined;
  let jump = 0;
  let distance = 0;
  let forehand = 0;
  for (let i = 0; i < 320; i++) {
    const side = i < 80 || i >= 240 ? 1 : -1;
    const flip = i % 160 === 40;
    const home = unpackInput([0, 0, 0, 0, 1]);
    const away = unpackInput([
      side,
      i < 130 ? 1 : -1,
      side * 15,
      4 * Math.sin(i / 15),
      flip ? 7 : 3,
    ]);
    const hits = stepDuel(game, { home, away });
    motion.update(game.age, hits);
    const raw = duelPose(game.away).blade;
    poseBlade(reference, raw, raw, 1);
    const pose = gripPose(raw);
    poseBlade(blade, pose, pose, 1);
    act(blade, motion, game.age);
    if (i % 5 === 0)
      expect(jerseyClearance(scene, blade)).toBeGreaterThan(0.005);
    const grip = socket.localToWorld(new Vector3(0, 0.047, 0));
    distance = Math.max(distance, grip.distanceTo(raw.position));
    const axis = new Vector3(0, -0.13, 0);
    expect(blade.localToWorld(axis.clone()).distanceTo(reference.localToWorld(axis))).toBeLessThan(
      0.001,
    );
    expect(
      blade.getWorldDirection(new Vector3()).dot(reference.getWorldDirection(new Vector3())),
    ).toBeCloseTo(-1, 5);
    const centre = head.getWorldPosition(new Vector3());
    if (previous)
      jump = Math.max(jump, previous.distanceTo(centre));
    previous = centre;
    forehand = Math.max(forehand, motion.forehand);
  }
  expect(forehand).toBeGreaterThan(0.9);
  expect(distance).toBeLessThan(0.001);
  expect(jump).toBeLessThan(0.06);
});

// Measure the skinned front of the shirt, excluding the moving sleeves.
// The blade itself can be well clear while the forearm cuts through it.
function forearmGap(scene: Object3D): number {
  scene.updateMatrixWorld(true);
  const arm = new Line3(
    joint(scene, "lowerarm_r").getWorldPosition(new Vector3()),
    joint(scene, "hand_r").getWorldPosition(new Vector3()),
  );
  const vertex = new Vector3();
  const closest = new Vector3();
  let gap = Infinity;
  scene.traverse((part) => {
    if (!(part instanceof SkinnedMesh) || !part.name.startsWith("Match_jersey"))
      return;
    const indices = part.geometry.getAttribute("skinIndex");
    for (let i = 0; i < indices.count; i++) {
      if (part.skeleton.bones[indices.getX(i)]?.name.startsWith("upperarm"))
        continue;
      part.getVertexPosition(i, vertex).applyMatrix4(part.matrixWorld);
      arm.closestPointToPoint(vertex, true, closest);
      gap = Math.min(gap, closest.distanceTo(vertex));
    }
  });
  expect(Number.isFinite(gap)).toBe(true);
  return gap;
}

test.each(styles.body)(
  "%s the remote forearm clears the shirt and the free hand opens on a wide backhand",
  async (body) => {
    const { scene, animations } = await loadRig(body);
    const act = createActor(scene, animations);
    const blade = paddleModel(true, true);
    const palm = joint(scene, "middle_01_l");
    const game = createDuel("home");
    const motion = new RemoteMotion(game);
    const home = unpackInput([0, 0, 0, 0, 3]);
    for (let i = 0; i < 72; i++) {
      const away = unpackInput([0, 0, i < 20 ? -17 : 0, 0, i === 40 ? 7 : 3]);
      const hits = stepDuel(game, { home, away });
      motion.update(game.age, hits);
      const pose = gripPose(duelPose(game.away).blade);
      poseBlade(blade, pose, pose, 1);
      act(blade, motion, game.age);
      if (i === 34)
        expect(blade.position.x - motion.root.x).toBeGreaterThan(0.4);
      if (i % 4 === 0) {
        expect(forearmGap(scene)).toBeGreaterThan(0.06);
        expect(palm.getWorldPosition(new Vector3()).distanceTo(blade.position)).toBeGreaterThan(
          0.14,
        );
      }
    }
  },
);

test(
  "the whole remote pose interpolates with the blade through a running face change",
  async () => {
    const { scene, animations } = await loadRig();
    const act = createActor(scene, animations);
    const blade = paddleModel(true, true);
    const game = createDuel("home");
    const motion = new RemoteMotion(game);
    const home = unpackInput([0, 0, 0, 0, 3]);
    const parts = ["Head", "hand_l", "lowerarm_r", "foot_r"].map((name) => joint(scene, name));
    const positions = (): Vector3[] => parts.map((part) => part.getWorldPosition(new Vector3()));
    let previous = gripPose(duelPose(game.away).blade);
    for (let i = 0; i < 42; i++) {
      poseBlade(blade, previous, previous, 1);
      act(blade, motion, game.age, null);
      const before = positions();
      const away = unpackInput([-1, 0, i < 18 ? -9 : 0, 0, i === 19 ? 7 : 3]);
      const hits = stepDuel(game, { home, away });
      motion.update(game.age, hits);
      const next = gripPose(duelPose(game.away).blade);
      // Sampling another time first must not accumulate the inverse kinematics.
      for (const alpha of [0.5, 1, 0]) {
        poseBlade(blade, previous, next, alpha);
        act(blade, motion, motion.time(alpha), null);
      }
      expect(positions()).toEqual(before);
      previous = next;
    }
  },
);

test.each(
  styles.body,
)("%s a full reach at the net keeps the remote hips behind the end line", async (body) => {
  const { scene, animations } = await loadRig(body);
  const act = createActor(scene, animations);
  const blade = paddleModel(true, true);
  const game = createDuel("home");
  const motion = new RemoteMotion(game);
  const home = unpackInput([0, 0, 0, 0, 3]);
  for (let i = 0; i < 85; i++) {
    const away = unpackInput([0, 1, i < 20 ? 7 : 0, i < 20 ? 55 : 0, 3]);
    const hits = stepDuel(game, { home, away });
    motion.update(game.age, hits);
  }
  const pose = gripPose(duelPose(game.away).blade);
  poseBlade(blade, pose, pose, 1);
  act(blade, motion, game.age);
  expect(blade.position.z).toBeGreaterThan(-0.75);
  expect(joint(scene, "pelvis").getWorldPosition(new Vector3()).z).toBeLessThan(
    -TABLE.length / 2 - 0.12,
  );
});
