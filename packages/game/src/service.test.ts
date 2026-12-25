import { expect, test } from "vitest";

import {
  BALL,
  createGameState,
  createRallyHand,
  createTraining,
  FOOTWORK,
  SIMULATION_HZ,
  stepTraining,
  stepTrainingHand,
  TABLE,
  type CourtContact,
  type ServeMode,
  type TickInput,
  type Training,
} from "./index";

function drill(mode: ServeMode = "alternate", turn = 0, depth?: number): {
  match: Training;
  hits: CourtContact[];
  serve(forward?: number, right?: number, delay?: number): void;
  step(pressed?: boolean, forward?: number, right?: number, walk?: number): void;
  peak(): number;
  maxStep(): number;
} {
  const match = createTraining(mode, turn);
  const seat = createGameState("singles").home[0];
  if (!seat)
    throw new Error("Missing practice player");
  const player = seat;
  player.position.z = depth ?? player.position.z;
  const hand = createRallyHand(player);
  const hits: CourtContact[] = [];
  let peak = match.ball.position.y;
  let maxStep = 0;
  function step(pressed = false, forward = 0, right = 0, walk = 0): void {
    const input: TickInput = {
      movement: { right: walk, forward: 0 },
      paddle: { right, forward },
      primary: { pressed, held: pressed, released: !pressed },
    };
    const from = hand.blade;
    const to = stepTrainingHand(match, hand, player, { block: true }, input);
    hits.push(...stepTraining(match, { from, to }));
    const { x, y, z } = from.position;
    if (match.age > 1)
      maxStep = Math.max(
        maxStep,
        Math.hypot(x - to.position.x, y - to.position.y, z - to.position.z),
      );
    peak = Math.max(peak, match.ball.position.y);
  }
  function serve(forward = 100, right = 0, delay = 22): void {
    for (let tick = 0; tick < 280 && !match.outcome && match.service?.phase !== "live"; tick++) {
      const push = tick >= delay && tick < delay + 8;
      step(tick === 0, push ? forward / 8 : 0, push ? right / 8 : 0);
    }
  }
  return { match, step, hits, serve, peak: () => peak, maxStep: () => maxStep };
}

function restart(match: Training): void {
  const feed = match.feed;
  for (let i = 0; i < SIMULATION_HZ && match.feed === feed; i++)
    stepTraining(match);
  expect(match.feed).toBe(feed + 1);
}

test("a click releases a stationary ball, walking after release cannot drag the toss", () => {
  const { match, step, hits } = drill();
  for (let i = 0; i < 300; i++)
    step(false, 1, 0, 0.1);
  expect(match.service?.phase).toBe("ready");
  expect(match.ball.velocity.y).toBe(0);
  step(true);
  const release = { ...match.ball.position };
  expect(release.x).toBeGreaterThan(0.3);
  for (let i = 0; i < 36; i++)
    step(i === 18, 0, 0, -1);
  expect(match.ball.position.x).toBe(release.x);
  expect(match.ball.position.z).toBe(release.z);
  expect(match.ball.position.y - release.y).toBeGreaterThan(0.35);
  expect(match.ball.angularVelocity).toEqual({ x: 0, y: 0, z: 0 });
  expect(hits).toHaveLength(0);
});

test.each(["player", "bot"] as const)("a %s serve starts a playable rally on the same ball", (
  mode: ServeMode,
) => {
  const { match, step, hits, serve, peak, maxStep } = drill(mode);
  const ball = match.ball;
  const sign = mode === "player" ? 1 : -1;
  serve();
  expect(match.service?.phase).toBe("live");
  expect(match.returns).toBe(0);
  expect(hits.map((hit) => hit.kind)).toEqual(["paddle", "table", "table"]);
  const [strike, own, other] = hits;
  if (!strike || strike.kind !== "paddle" || !own || !other)
    throw new Error("Incomplete service");
  expect(strike.time * SIMULATION_HZ).toBeCloseTo(0.5, 5);
  expect(strike.offset).toBeLessThan(0.001);
  expect(strike.incoming.position.z * sign).toBeGreaterThan(TABLE.length / 2);
  expect(strike.incoming.velocity.y).toBeLessThan(-2);
  expect(peak() - strike.incoming.position.y).toBeGreaterThan(0.35);
  expect(own.point.z * sign).toBeGreaterThan(0);
  expect(other.point.z * sign).toBeLessThan(0);
  expect(maxStep()).toBeLessThan(0.06);
  for (let i = 0; i < 360 && match.returns < 1; i++)
    step();
  expect(match.ball).toBe(ball);
  expect(match.outcome).toBeUndefined();
  expect(match.returns).toBe(1);
});

test("six bot serves vary pace, depth and lane and land legally", () => {
  const speed: number[] = [];
  const lanes: number[] = [];
  const depth: number[] = [];
  for (let i = 0; i < 6; i++) {
    const { match, hits, serve } = drill("bot", i);
    serve();
    expect(match.service?.phase).toBe("live");
    const [strike, , bounce] = hits;
    if (!strike || !bounce)
      throw new Error("Missing contacts");
    speed.push(strike.outgoing.velocity.z);
    lanes.push(bounce.point.x);
    depth.push(bounce.point.z);
  }
  expect(Math.max(...speed) - Math.min(...speed)).toBeGreaterThan(1);
  expect(Math.max(...depth) - Math.min(...depth)).toBeGreaterThan(0.2);
  expect(Math.min(...lanes)).toBeLessThan(-0.2);
  expect(Math.max(...lanes)).toBeGreaterThan(0.2);
});

test("a diagonal swipe mirrors both sidespin and landing, a longer one gains pace", () => {
  function shot(push: number, right: number): number[] {
    const { serve, hits } = drill();
    serve(push, right);
    const [strike, , bounce] = hits;
    if (!strike || !bounce)
      throw new Error("Missing contacts");
    return [strike.outgoing.angularVelocity.y, bounce.point.x, -strike.outgoing.velocity.z];
  }
  const left = shot(120, -70);
  const right = shot(120, 70);
  expect(left[0]).toBeGreaterThan(45);
  expect(right[0]).toBeLessThan(-45);
  expect(left[1]).toBeLessThan(-0.35);
  expect(right[1]).toBeGreaterThan(0.35);
  expect(shot(190, 0)[2]).toBeGreaterThan(6.7);
  expect(shot(45, 0)[2]).toBeLessThan(5.3);
});

test("early and late swipes from the entire practice depth reach the far half", () => {
  for (const z of [FOOTWORK.near, 1.87, FOOTWORK.far])
    for (const delay of [0, 25, 52, 64])
      for (const pace of [30, 110, 200, 320, 500]) {
        const { match, serve } = drill("player", 0, z);
        serve(pace, 22, delay);
        expect(match.service?.phase).toBe("live");
      }
});

test("an early diagonal survives bringing the mouse back before contact", () => {
  const reference = drill();
  reference.serve(120, 45, 0);
  const { match, step, hits } = drill();
  step(true, 120, 45);
  step(false, -125, -45);
  for (let i = 0; i < 200 && match.service?.phase !== "live"; i++)
    step();
  expect(hits).toEqual(reference.hits);
});

test("a firm late swipe gives a deep serve with clearance and a playable return", () => {
  const { match, step, hits } = drill();
  let clearance = 0;
  for (let i = 0; i < 240 && hits.length < 4; i++) {
    const { y, z } = match.ball.position;
    step(i === 0, i >= 64 && i < 72 ? 40 : 0);
    const end = match.ball.position;
    if (z > 0 && end.z <= 0)
      clearance = y + (end.y - y) * z / (z - end.z) - TABLE.height - TABLE.netHeight - BALL.radius;
  }
  expect(clearance).toBeGreaterThan(0.04);
  expect(hits.map((hit) => hit.kind)).toEqual(["paddle", "table", "table", "paddle"]);
  expect(hits.at(2)?.point.z).toBeLessThan(-1.1);
  expect(match.outcome).toBeUndefined();
});

test("a cord that drops in repeats the second serve, a blocked serve changes sides", () => {
  const { match, hits, serve } = drill("alternate", 1);
  serve(1250);
  expect(hits.map((hit) => hit.kind)).toEqual(["paddle", "table", "cord", "table"]);
  expect(match.outcome).toBe("Let");
  restart(match);
  expect(match.service?.turn).toBe(1);
  expect(match.service?.server).toBe("player");
  serve(1450);
  expect(match.outcome).toBe("Serve into net");
  restart(match);
  expect(match.service?.server).toBe("bot");
  expect(match.service?.turn).toBe(2);
});

test("a click alone and a swipe after the falling ball miss the serve", () => {
  const { match, serve, hits } = drill();
  serve(0);
  expect(match.outcome).toBe("Missed serve");
  restart(match);
  serve(100, 0, 74);
  expect(match.outcome).toBe("Missed serve");
  expect(hits).toHaveLength(0);
  restart(match);
  expect(match.service?.server).toBe("bot");
});

test("a wide serve faults while a glancing top edge is in", () => {
  const wide = drill();
  wide.serve(225, 175);
  expect(wide.match.outcome).toBe("Serve out");
  const edge = drill();
  edge.serve(185, 158);
  expect(edge.hits.at(-1)?.kind).toBe("edge");
  expect(edge.match.service?.phase).toBe("live");
});

test("the first bounce must be on the server's half", () => {
  const { match, step } = drill("bot");
  for (let i = 0; i < 140 && match.service?.phase !== "first"; i++)
    step();
  match.ball.position.z = 0.2;
  for (let i = 0; i < 24 && !match.outcome; i++)
    step();
  expect(match.outcome).toBe("Wrong half");
  expect(match.returns).toBe(0);
});
