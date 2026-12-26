import {
  createDuel,
  duelCheck,
  DuelOpponent,
  duelView,
  MAX_LEAD,
  packInput,
  stepDuel,
  unpackInput,
  type SeatInput,
  type Team,
  type Update,
} from "@table-tennis/game";
import { expect, test } from "vitest";

import { Playback } from "./playback";
import { Prediction } from "./prediction";

type Frame = Extract<Update, { type: "frame" }>;

function deliver(packets: Frame[], ...clients: Prediction[]): void {
  for (const packet of packets)
    if (!clients.every((client) => client.confirm(packet)))
      throw new Error("Desync at tick " + packet.tick);
}

function delayedRally(side: Team, latency: number): {
  jump: number;
  near: number;
  contacts: number;
  returns: number;
  predictionError: number;
} {
  const local = new Prediction(side);
  const remote = new Prediction(side === "home" ? "away" : "home");
  const playback = new Playback(side);
  local.playback = playback;
  const corrections: number[] = [];
  local.corrected = (cm) => corrections.push(cm);
  const server = createDuel();
  const view = { ...duelView(local.live, side) };
  const queue: Frame[] = [];
  const player = new DuelOpponent();
  const peer = new DuelOpponent();
  let jump = 0;
  let near = 0;
  let contacts = 0;
  for (let tick = 1; tick <= 1250; tick++) {
    local.reconcile();
    remote.reconcile();
    const a = local.play(player.sample(local.live, side, local.confirmed));
    const b = remote.play(peer.sample(remote.live, remote.side, remote.confirmed));
    if (!a || !b)
      throw new Error("Unexpected stall");
    const [home, away] = side === "home" ? [a.sample, b.sample] : [b.sample, a.sample];
    stepDuel(server, { home: unpackInput(home), away: unpackInput(away) });
    queue.push({ type: "frame", epoch: 1, tick, pairs: [[home, away]], check: duelCheck(server) });
    const before = view.ball.position;
    const frame = duelView(local.live, side);
    Object.assign(view, frame);
    const hits = playback.present(view, local.lead);
    contacts += hits.filter((hit) => hit.kind === "paddle").length;
    const p = view.ball.position;
    const q = frame.ball.position;
    jump = Math.max(jump, Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z));
    if (q.z > 0.96 && frame.ball.velocity.z > 0)
      near = Math.max(near, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z));
    if (queue.length > latency && tick % 2 === 0)
      deliver(queue.splice(0, 2), local, remote);
  }
  deliver(queue, local, remote);
  local.reconcile();
  expect(local.live).toEqual(server);
  expect(corrections).toHaveLength(local.corrections);
  expect(corrections.every((cm) => cm > 1)).toBe(true);
  if (local.peak > .01)
    expect(Math.max(...corrections)).toBeCloseTo(local.peak * 100);
  expect(remote.confirmed).toEqual(server);
  return { jump, near, contacts, returns: server.returns, predictionError: local.peak };
}

test.each(
  ["home", "away"] as const,
)("playback for %s absorbs delayed far contacts before our swing", (side) => {
  for (const ticks of [2, 15, 25]) {
    const result = delayedRally(side, ticks);
    expect(result.returns).toBeGreaterThan(7);
    expect(result.contacts).toBeGreaterThanOrEqual(result.returns);
    expect(result.jump).toBeLessThan(0.16);
    expect(result.near).toBeLessThan(0.001);
    if (ticks > 10)
      expect(result.predictionError).toBeGreaterThan(result.jump);
  }
});

test("prediction caps a stalled link and accepts an authoritative reset", () => {
  const client = new Prediction("home");
  const input = unpackInput([1, 0, 0, 0, 1]);
  for (let i = 0; i < MAX_LEAD; i++)
    client.play(input);
  expect(client.live.home.player.position.x).toBeGreaterThan(0.4);
  expect(client.confirmed.tick).toBe(0);
  expect(client.play(input)).toBeUndefined();
  expect(client.confirm({ type: "frame", epoch: 1, tick: 20, pairs: [], check: 0 })).toBe(false);
  client.reset(createDuel("home"));
  expect(client.lead).toBe(0);
  expect(client.live).toEqual(client.confirmed);
});

test("the invited player sees their serve, score, feet and spin from their own side", () => {
  const game = createDuel();
  game.match.bot = 3;
  game.match.winner = "bot";
  game.ball.angularVelocity.x = 170;
  game.away.player.position.x = 0.3;
  const view = duelView(game, "away");
  expect(view.match).toMatchObject({ player: 3, bot: 0, winner: "player", server: "player" });
  expect(view.service.seat).toBe("home:1");
  expect(view.home.player.position.x).toBe(0.3);
  expect(view.ball.angularVelocity.x).toBe(-170);
  expect(view.ball.position.z).toBeGreaterThan(0);
  expect(game.ball.angularVelocity.x).toBe(170);
});

function scriptedSwing(tick: number): SeatInput {
  const swipe = tick > 81 && tick < 90 ? 21 : 0;
  const input = unpackInput([0, 0, tick % 5 - 2, swipe, 1]);
  input.primary.pressed = input.primary.held = tick === 61;
  input.primary.released = tick === 62;
  input.paddle.flip = tick === 174;
  input.manual = tick > 174;
  return input;
}

test(
  "late direction changes and a stalled batch replay exactly once without double flips",
  () => {
    const local = new Prediction("home");
    const server = createDuel("home");
    local.reset(structuredClone(server));
    const queue: Frame[] = [];
    for (let tick = 1; tick <= 420; tick++) {
      const home = scriptedSwing(tick);
      const away = unpackInput([tick % 72 < 36 ? -1 : 1, 0, tick % 9 - 4, 0, 1]);
      const next = local.play(home);
      if (!next)
        throw new Error("Queue exhausted");
      stepDuel(server, { home, away });
      queue.push({
        type: "frame",
        epoch: 1,
        tick,
        pairs: [[next.sample, packInput(away)]],
        check: duelCheck(server),
      });
      if (tick % 41 === 0 || tick === 420) {
        for (const packet of queue.splice(0))
          expect(local.confirm(packet)).toBe(true);
        local.reconcile();
        expect(local.live).toEqual(server);
      }
    }
    expect(server.home.hand.paddle.manual).toBe(true);
  },
);

test("a divergent score is detected and repaired by a fresh snapshot", () => {
  const local = new Prediction("home");
  const server = createDuel();
  const idle = unpackInput([0, 0, 0, 0, 1]);
  local.play(idle);
  local.confirmed.match.player++;
  stepDuel(server, { home: idle, away: idle });
  expect(
    local.confirm({
      type: "frame",
      epoch: 1,
      tick: 1,
      pairs: [[packInput(idle), packInput(idle)]],
      check: duelCheck(server),
    }),
  ).toBe(false);
  local.reset(structuredClone(server));
  expect(local.live).toEqual(server);
});

test("backpressure preserves a serve click without combining stalled mouse travel", () => {
  const local = new Prediction("home");
  const server = createDuel("home");
  local.reset(structuredClone(server));
  const idle = unpackInput([0, 0, 0, 0, 1]);
  for (let i = 0; i < MAX_LEAD; i++)
    local.play(idle);
  expect(local.play(unpackInput([0, 0, 10, 75, 25]))).toBeUndefined();
  expect(local.play(unpackInput([0, 0, 10, 85, 33]))).toBeUndefined();
  stepDuel(server, { home: idle, away: idle });
  expect(
    local.confirm({
      type: "frame",
      epoch: 1,
      tick: 1,
      pairs: [[packInput(idle), packInput(idle)]],
      check: duelCheck(server),
    }),
  ).toBe(true);
  expect(local.play(idle)?.sample).toEqual([0, 0, 0, 0, 41]);
  expect(local.live.service.phase).toBe("toss");
});

// A late lateral swipe looks like a straight passive block to Blue until
// the packet arrives. Exercise the same serve and swipe on either side.
function lateSwipe(side: Team, latency: number, sweep: number): number {
  const server = createDuel(side);
  const blue = new DuelOpponent();
  const peer = new Prediction(side);
  peer.reset(structuredClone(server));
  const queue: Frame[] = [];
  for (let tick = 1; tick <= 440 && !server.outcome && server.returns < 2; tick++) {
    peer.reconcile();
    const shot = unpackInput([0, 0, tick >= 219 && tick < 225 ? sweep : 0, 0, 1]);
    const response = blue.sample(peer.live, side, peer.confirmed);
    const { home, away } = side === "away"
      ? { home: shot, away: response }
      : { home: response, away: shot };
    stepDuel(server, { home, away });
    if (!peer.play(response))
      throw new Error("Unexpected stall");
    queue.push({
      type: "frame",
      tick,
      epoch: 1,
      pairs: [[packInput(home), packInput(away)]],
      check: duelCheck(server),
    });
    if (tick % 2 === 0 && queue.length > latency)
      deliver(queue.splice(0, 2), peer);
  }
  return server.returns;
}

test.each(["home", "away"] as const)("Blue at %s follows the confirmed angle after a late swipe", (
  side,
) => {
  for (const sweep of [-13, 7])
    for (const lag of [0, 8, 16])
      expect(lateSwipe(side, lag, sweep)).toBe(2);
});
