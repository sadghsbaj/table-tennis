import { expect, test } from "vitest";

import { stepCourtFlight, type CourtContact, type TeamReceive } from "./bounce";
import {
  createDoublesDrill,
  stepDoublesDrill,
  type DoublesDrill,
  type FeedPattern,
} from "./doubles";
import { stepRallyHand } from "./rally";
import { BALL, SIMULATION_HZ, TABLE } from "./world";
import type { TickInput } from "./input";
import type { SeatId, SeatSweep } from "./paddle-contact";
import type { BallState } from "./state";

function recordHits(drill: DoublesDrill, hits: CourtContact[], returns: SeatId[]): void {
  for (const hit of hits) {
    if (hit.kind !== "paddle" || !hit.seat)
      continue;
    expect(drill.phase).toBe("closed");
    expect(drill.lastHit).toEqual({
      seat: hit.seat,
      time: hit.time,
      tick: drill.tick,
      feed: drill.feed,
    });
    returns.push(hit.seat);
  }
}

function run(pattern: FeedPattern, moveTicks = 0, miss = false): SeatId[] {
  const drill = createDoublesDrill(pattern);
  const { player, hand } = drill.local;
  const input: TickInput = {
    movement: { right: 0, forward: 0 },
    paddle: { right: 0, forward: 0 },
    primary: { held: false, pressed: false, released: false },
  };
  const returns: SeatId[] = [];
  let swung = false;
  for (let tick = 0; tick < 7.5 * SIMULATION_HZ; tick++) {
    input.movement.right = drill.tick < moveTicks ? 1 : 0;
    input.paddle.forward = miss && drill.age >= 75 && drill.age < 86 ? 24 : 0;
    const from = hand.blade;
    const to = stepRallyHand(
      hand,
      player,
      { block: true },
      input,
      drill.age >= 0 && !drill.struck ? drill.ball : undefined,
    );
    if (input.paddle.forward && to.position.z < from.position.z - 0.003)
      swung = true;
    const hits = stepDoublesDrill(drill, { from, to });
    recordHits(drill, hits, returns);
  }
  expect(swung).toBe(miss);
  return returns;
}

test("mixed feeds cover left, middle and right with no forced rotation", () => {
  expect(run("Mix")).toEqual(["home:1", "home:2", "home:2"]);
});

test("a missed swipe leaves the centre live for the player behind", () => {
  expect(run("Middle", 0, true)).toEqual(["home:2", "home:2", "home:2"]);
});

test("stepping into the middle takes the same feeds ahead of the partner", () => {
  expect(run("Middle", 27)).toEqual(["home:1", "home:1", "home:1"]);
});

function blade(seat: SeatId, speed: number, z = 1.6, y = 1.1): SeatSweep {
  const from = { position: { x: 0, y, z }, roll: 0, pitch: 0, yaw: 0 };
  return { seat, from, to: { ...from, position: { x: 0, y, z: z - speed / SIMULATION_HZ } } };
}

function incoming(): BallState {
  return {
    position: { x: 0, y: 1.1, z: 1.56 },
    velocity: { x: 0, y: 0, z: 3 },
    angularVelocity: { x: 140, y: 0, z: 0 },
  };
}

test("the earlier sweep wins in either order and applies the same impulse as singles", () => {
  const slow = blade("home:1", 1);
  const fast = blade("home:2", 3);
  const reference = incoming();
  const [single] = stepCourtFlight(reference, "air", fast);
  expect(single?.kind).toBe("paddle");
  for (const paddles of [[slow, fast], [fast, slow]]) {
    const ball = incoming();
    const hits = stepCourtFlight(ball, "air", { team: "home", phase: "open", paddles });
    expect(hits).toEqual([{ ...single, seat: "home:2" }]);
    expect(ball).toEqual(reference);
  }
});

test("only the receiving team can claim a return", () => {
  const paddles = [blade("home:1", 1), blade("away:1", 4)];
  const hits = stepCourtFlight(incoming(), "air", { team: "home", phase: "open", paddles });
  expect(hits).toMatchObject([{ kind: "paddle", seat: "home:1" }]);
});

test("exact ties use seat ID and a closed window stays closed on the next tick", () => {
  const a = blade("home:1", 2);
  const b = blade("home:2", 2);
  for (const paddles of [[a, b], [b, a]]) {
    const receive: TeamReceive = { team: "home", phase: "open", paddles };
    expect(stepCourtFlight(incoming(), "air", receive)).toMatchObject([
      { kind: "paddle", seat: a.seat },
    ]);
    expect(stepCourtFlight(incoming(), "air", receive)).toEqual([]);
  }
});

test("a first bounce opens a same-tick return and a second bounce closes it", () => {
  const height = TABLE.height + BALL.radius;
  const paddles = [blade("home:2", 0, 1, height)];
  for (const phase of ["waiting", "open"] as const) {
    const ball = incoming();
    ball.position = { x: 0, y: height + 0.002, z: 0.96 };
    ball.velocity.y = -2;
    const receive: TeamReceive = { team: "home", phase, paddles };
    const hits = stepCourtFlight(ball, "gravity", receive);
    expect(hits.map((hit) => hit.kind)).toEqual(
      phase === "waiting" ? ["table", "paddle"] : ["table"],
    );
    expect(receive.phase).toBe("closed");
  }
});

test("no volley before the bounce and an earlier body contact beats both paddles", () => {
  const paddles = [blade("home:1", 2), blade("home:2", 1)];
  expect(
    stepCourtFlight(incoming(), "air", { team: "home", phase: "waiting", paddles }),
  ).toEqual([]);
  const a = { x: 0, y: 1.05, z: 1.632 };
  const segment = { a, b: { ...a, y: 1.15 } };
  const receive: TeamReceive = { team: "home", phase: "open", paddles };
  const hits = stepCourtFlight(
    incoming(),
    "air",
    receive,
    [{ part: "hand", radius: 0.05, from: segment, to: segment }],
  );
  expect(hits.map((hit) => hit.kind)).toEqual(["body"]);
  expect(receive.phase).toBe("closed");
});
