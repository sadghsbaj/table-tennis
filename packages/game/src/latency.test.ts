import { expect, test } from "vitest";

import {
  createGameState,
  createRallyHand,
  createTraining,
  DEFAULT_LINK,
  LatencyRally,
  SIMULATION_HZ,
  stepTraining,
  stepTrainingHand,
  type BallState,
  type CourtContact,
  type LinkSettings,
  type TickInput,
  type Training,
} from "./index";

interface Result {
  stats: LatencyRally["stats"];
  home: number;
  away: number;
  peakDelay: number;
  timeline: number[];
  feed: number;
  ball: BallState;
  returns: number;
}

function track(ball: BallState, x: number): TickInput {
  const { position, velocity } = ball;
  const crossing = velocity.z > 0 && position.z >= 0 && position.z < velocity.z / SIMULATION_HZ;
  const lane = position.x + velocity.x * (1.38 - position.z) / velocity.z;
  return {
    movement: { right: 0, forward: 0 },
    paddle: {
      right: crossing ? Math.round((lane - x) / 0.00125) : 0,
      forward: 0,
    },
    primary: { held: false, pressed: false, released: false },
  };
}

function rally(options: Partial<LinkSettings>, ticks = 30 * SIMULATION_HZ, drive = false): Result {
  const net = new LatencyRally({ ...DEFAULT_LINK, ...options });
  const player = createGameState("singles").home[0];
  if (!player)
    throw new Error("Missing practice player");
  const hand = createRallyHand(player);
  const reference = createTraining();
  const timeline: number[] = [];
  let away = 0;
  let home = 0;
  let peakDelay = 0;
  let displayAge = net.local.age;
  function show({ state, hits }: { state: Training; hits: CourtContact[] }): void {
    displayAge = state.age;
    for (const hit of hits) {
      if (hit.kind !== "paddle")
        continue;
      if (hit.point.z < 0)
        away++;
      else
        home++;
    }
    if (options.ping === 0) {
      expect(state.ball).toEqual(reference.ball);
      expect(state.partner).toEqual(reference.partner);
    }
  }

  for (let i = 1; i <= ticks; i++) {
    const input = track(net.local.ball, hand.paddle.target.x);
    if (drive)
      input.paddle = driveMotion(i - 1);
    const from = hand.blade;
    const to = stepTrainingHand(net.local, hand, player, { block: true }, input);
    const sweep = { from, to };
    stepTraining(reference, sweep);
    net.step(sweep, player.position, undefined, show);
    away += net.lateImpacts().filter((hit) => hit.kind === "paddle").length;
    if (net.local.struck && timeline.length === 0)
      timeline.push(i);
    if (net.stats.returns === 1 && timeline.length === 1)
      timeline.push(i);
    peakDelay = Math.max(peakDelay, net.local.age - displayAge);
  }
  return {
    stats: net.stats,
    home,
    away,
    peakDelay,
    timeline,
    feed: net.local.feed,
    ball: net.local.ball,
    returns: net.local.returns,
  };
}

test("zero ping reproduces the local rally tick for tick", () => {
  const result = rally({ ping: 0 }, 1200);
  expect(result.away).toBeGreaterThan(3);
  expect(result.peakDelay).toBe(0);
  expect(result.stats.corrections).toBe(0);
});

test.each([
  20,
  40,
  80,
  120,
  200,
])("at %i ms a buffered rally hides late hits without changing the physics", (ping) => {
  const raw = rally({ ping, smooth: false });
  const smooth = rally({ ping, smooth: true });

  expect(raw.timeline[0]).toBe(rally({ ping: 0 }, 200).timeline[0]);
  expect(smooth.timeline).toEqual(raw.timeline);
  expect(smooth.ball).toEqual(raw.ball);
  expect(smooth.feed).toEqual(1);
  expect(smooth.returns).toBeGreaterThanOrEqual(15);
  expect(raw.peakDelay).toBe(0);
  expect(smooth.peakDelay).toBe(Math.round(ping * SIMULATION_HZ / 1000));
  expect(raw.stats.corrections).toBeGreaterThan(0);
  expect(smooth.stats.corrections).toBe(0);
  expect(raw.away).toBe(raw.stats.returns);
  expect(smooth.away).toBe(smooth.stats.returns);
});

test("jitter and missing packets repair in order without losing a stroke", () => {
  const result = rally({ ping: 120, jitter: 30, loss: 5 });
  expect(result.stats.lost).toBeGreaterThan(0);
  expect(result.returns).toBeGreaterThanOrEqual(15);
  expect(result.home - result.away).toBeLessThanOrEqual(1);
  expect(result).toEqual(rally({ ping: 120, jitter: 30, loss: 5 }));
});

function driveMotion(tick: number): TickInput["paddle"] {
  if (tick === 1)
    return { right: 0, forward: -110 };
  return { right: tick >= 171 && tick < 180 ? 16 : 0, forward: tick >= 165 && tick < 189 ? 32 : 0 };
}

test("a fast diagonal shot still produces one return through the delayed bot", () => {
  const direct = rally({ ping: 0 }, 320, true);
  const remote = rally({ ping: 80 }, 320, true);
  expect(remote.away).toBe(1);
  expect(remote.timeline[1]).toBe((direct.timeline[1] ?? 0) + 10);
  expect(remote.ball).toEqual(direct.ball);
});

test("footwork and paddle arrive together after both legs of the trip", () => {
  const link = new LatencyRally({ ...DEFAULT_LINK, ping: 100 });
  const player = createGameState("singles").home[0];
  if (!player)
    throw new Error("Missing practice player");
  const hand = createRallyHand(player);
  for (let i = 1; i <= 30; i++) {
    const from = hand.blade;
    const input = track(link.local.ball, 0);
    input.movement.right = 1;
    input.paddle.right = 5;
    const to = stepTrainingHand(link.local, hand, player, { block: true }, input);
    link.step({ from, to }, player.position, undefined, () => undefined);
    if (i === 1) {
      expect(link.stats.localFeet?.x).toBeGreaterThan(0);
      expect(link.stats.localBlade).toEqual(to.position);
    }
    if (i <= 12)
      expect(link.stats.feet).toBeUndefined();
    else {
      expect(link.stats.age).toBe(100);
      expect(link.stats.feet?.x).toBeLessThan(player.position.x);
      expect(link.stats.blade?.x).toBeLessThan(to.position.x);
    }
  }
});
