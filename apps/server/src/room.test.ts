import {
  createDuel,
  duelCheck,
  DuelOpponent,
  MAX_LEAD,
  packInput,
  stepDuel,
  unpackInput,
  validSample,
  type Sample,
  type Team,
  type Update,
} from "@table-tennis/game";
import { expect, test } from "vitest";

import { Room } from "./room";

const idle: Sample = [0, 0, 0, 0, 1];

function connected(): {
  room: Room;
  updates: Update[];
  submit: (side: Team, tick: number, inputs: Sample[], revision?: number) => boolean;
  revision: () => number;
} {
  const room = new Room();
  const updates: Update[] = [];
  let epoch = -1;
  for (const side of ["home", "away"] as const) {
    room.join(side, (message) => {
      if (message.type === "state")
        epoch = message.epoch;
      if (side === "home")
        updates.push(structuredClone(message));
    });
    room.receive(side, { type: "ready", active: true });
  }
  function submit(side: Team, tick: number, samples: Sample[], revision = epoch): boolean {
    return room.receive(side, { type: "input", tick, samples, epoch: revision });
  }
  return { room, updates, submit, revision: () => epoch };
}

test("all mouse edges survive one packet, with no axis quantization", () => {
  for (let mask = 0; mask < 64; mask++) {
    const sample: Sample = [Math.SQRT1_2, -Math.SQRT1_2, -1.23781, 92.4, mask];
    expect(validSample(sample)).toBe(true);
    expect(packInput(unpackInput(sample))).toEqual(sample);
  }
  for (const invalid of [null, [], [2, 0, 0, 0, 0], [0, 0, Infinity, 0, 0], [0, 0, 0, 0, 64]])
    expect(validSample(invalid)).toBe(false);
});

test("one seat cannot skip, overwrite, flood or advance a tick alone", () => {
  const { room, updates, submit } = connected();
  expect(room.join("home", () => {})).toBe(false);
  expect(submit("home", 2, [idle])).toBe(false);
  expect(submit("home", 1, Array(MAX_LEAD + 1).fill(idle))).toBe(false);
  expect(submit("home", 1, [idle])).toBe(true);
  expect(submit("home", 1, [idle])).toBe(false);
  room.advance(performance.now() + 100);
  expect(updates.at(-1)).toMatchObject({ type: "state", playing: true, game: { tick: 0 } });
  submit("away", 1, [idle]);
  room.advance(performance.now() + 200);
  expect(updates.at(-1)).toMatchObject({ type: "frame", tick: 1 });
});

test(
  "pause, peer replacement and resync drop stale inputs while keeping confirmed points",
  () => {
    const { room, updates, submit, revision } = connected();
    const epoch = revision();
    submit("home", 1, [idle, idle]);
    submit("away", 1, [idle]);
    room.advance(performance.now() + 100);
    room.receive("home", { type: "ready", active: false });
    expect(updates.at(-1)).toMatchObject({ playing: false, game: { tick: 1 } });
    room.receive("home", { type: "ready", active: true });
    submit("away", 2, [idle], epoch);
    room.leave("away");
    expect(updates.at(-1)).toMatchObject({ connected: false, game: { tick: 1 } });
    room.join("away", () => {});
    room.receive("away", { type: "ready", active: true });
    room.receive("home", { type: "sync", epoch: revision() });
    expect(submit("away", 2, [idle])).toBe(true);
    expect(submit("home", 2, [idle])).toBe(true);
    room.advance(performance.now() + 200);
    expect(updates.at(-1)).toMatchObject({ type: "frame", tick: 2 });
    room.receive("home", { type: "reset", epoch: revision() });
    expect(updates.at(-1)).toMatchObject({ game: { tick: 0, match: { first: "player" } } });
    room.leave("home");
    room.leave("away");
    expect(room.empty).toBe(true);
  },
);

test("a full match commits exactly the local score despite uneven delivery", () => {
  const { room, updates, submit } = connected();
  const game = createDuel();
  const home = new DuelOpponent();
  const away = new DuelOpponent();
  let time = performance.now() + 40;
  const backlog: Sample[] = [];
  let checkpoints = 0;
  for (let tick = 1; tick <= 15000 && !game.match.winner; tick++) {
    const a = home.sample(game, "home");
    const b = away.sample(game, "away");
    if (game.returns >= 2) {
      a.movement.right = 1;
      a.paddle.right = 60;
    }
    stepDuel(game, { home: a, away: b });
    submit("home", tick, [packInput(a)]);
    backlog.push(packInput(b));
    time += 1000 / 120;
    if (tick % 6 && !game.match.winner)
      continue;
    submit("away", tick - backlog.length + 1, backlog.splice(0));
    room.advance(time);
    const frame = updates.at(-1);
    if (frame?.type === "frame" && frame.check !== duelCheck(game))
      throw new Error("Diverged on tick " + tick);
    checkpoints++;
  }
  expect(checkpoints).toBeGreaterThan(300);
  expect(game.match.winner).toBe("bot");
  expect(updates.at(-1)).toMatchObject({
    playing: false,
    game: { tick: game.tick, match: game.match },
  });
});

test("the authority reports signed queue imbalance after pairing inputs", () => {
  const { room, submit, updates } = connected();
  submit("home", 1, [idle, idle, idle]);
  submit("away", 1, [idle]);
  room.advance(performance.now() + 100);
  expect(updates.at(-1)).toMatchObject({ type: "frame", tick: 1, skew: 2 });
  submit("away", 2, [idle, idle, idle]);
  room.advance(performance.now() + 200);
  expect(updates.at(-1)).toMatchObject({ type: "frame", tick: 3, skew: -1 });
});

test("a brief outage on both seats keeps the last confirmed tick until expiry", () => {
  const { room, submit } = connected();
  submit("home", 1, [idle, idle]);
  submit("away", 1, [idle]);
  room.advance(performance.now() + 100);
  room.leave("home", true);
  room.leave("away", true);
  const now = performance.now();
  expect(room.expired(now + 10000)).toBe(false);
  expect(room.expired(now + 16000)).toBe(true);
  const snapshot: Update[] = [];
  room.join("home", (message) => snapshot.push(message));
  expect(room.expired(now + 16000)).toBe(false);
  expect(snapshot.at(-1)).toMatchObject({ playing: false, game: { tick: 1 } });
  room.leave("home");
  expect(room.expired(performance.now())).toBe(true);
});

test("only the original account can reclaim a disconnected seat", () => {
  const room = new Room();
  const updates: Update[] = [];
  const send = (update: Update): void => {
    updates.push(update);
  };
  expect(room.join("home", send, "a")).toBe(true);
  expect(room.join("away", send, "b")).toBe(true);
  room.leave("home", true);
  expect(room.join("home", send, "b")).toBe(false);
  expect(room.join("home", send, "c")).toBe(false);
  expect(room.join("home", send, "a")).toBe(true);
  expect(updates.at(-1)).toMatchObject({ type: "state", connected: true });
});
