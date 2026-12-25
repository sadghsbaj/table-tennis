import { expect, test } from "vitest";

import { createDoublesDrill, stepDoublesDrill, type DoublesDrill } from "./doubles";
import { stepRallyHand } from "./rally";
import { createTeammate, teammateInput } from "./teammate";
import { SIMULATION_HZ } from "./world";
import type { CourtContact } from "./bounce";

function advance(drill: DoublesDrill, right = 0, swipe = 0): CourtContact[] {
  const { player, hand } = drill.local;
  const from = hand.blade;
  const input = {
    movement: { right, forward: 0 },
    paddle: { right: swipe, forward: 0 },
    primary: { held: false, pressed: false, released: false },
  };
  const ball = drill.age >= 0 && !drill.struck ? drill.ball : undefined;
  const to = stepRallyHand(hand, player, { block: true }, input, ball);
  return stepDoublesDrill(drill, { from, to });
}

test(
  "the partner reacts to actual flight after a delay, even when the dial says Left",
  () => {
    const drill = createDoublesDrill("Left");
    while (drill.age < 0)
      advance(drill);
    drill.ball.velocity.x = 0.87;
    const start = { ...drill.mate.hand.blade.position };
    for (let i = 0; i < SIMULATION_HZ / 10; i++)
      advance(drill);
    expect(drill.bot.role).toBe("ready");
    expect(drill.mate.hand.blade.position).toEqual(start);
    const hits: CourtContact[] = [];
    while (drill.age < 180)
      hits.push(...advance(drill));
    expect(hits.filter((hit) => hit.kind === "paddle")).toMatchObject([{ seat: "home:2" }]);
    expect(hits.some((hit) => hit.kind === "table" && hit.point.z < 0)).toBe(true);
  },
);

test("a full crossover opens the opposite wing and the partner returns from there", () => {
  const drill = createDoublesDrill("Left");
  for (let i = 0; i < 53; i++)
    advance(drill, 1);
  while (drill.age < 60)
    advance(drill);
  expect(drill.local.player.position.x).toBeGreaterThan(0.3);
  expect(drill.mate.player.position.x).toBeLessThan(-0.25);
  expect(drill.bot.role).toBe("take");
  while (drill.age < 120)
    advance(drill);
  expect(drill.lastHit?.seat).toBe("home:2");
});

test(
  "a deep player running into the middle gets space without a last-second interception",
  () => {
    const drill = createDoublesDrill("Middle");
    drill.local.player.position.z = 2.25;
    const roles = new Set<string>();
    while (drill.age < 120) {
      advance(drill, drill.age >= 35 && drill.age < 73 ? 1 : 0);
      if (drill.age > 50 && !drill.struck)
        roles.add(drill.bot.role);
    }
    expect([...roles]).toEqual(["yield"]);
    expect(drill.lastHit?.seat).toBe("home:1");
  },
);

test("a late miss is saved from behind and the partner recovers to open space", () => {
  const drill = createDoublesDrill("Middle");
  while (drill.age < 70)
    advance(drill, drill.tick < 27 ? 1 : 0);
  expect(drill.bot.role).toBe("cover");
  expect(drill.mate.hand.blade.position.z).toBeGreaterThan(
    drill.local.hand.blade.position.z + 0.12,
  );
  for (let i = 0; i < 11; i++)
    advance(drill, 0, 32);
  while (drill.age < 100)
    advance(drill);
  expect(drill.lastHit?.seat).toBe("home:2");
  expect(drill.bot.role).toBe("recover");
  while (drill.age < 185)
    advance(drill);
  expect(drill.bot.role).toBe("ready");
  expect(Math.abs(drill.mate.player.position.x)).toBeGreaterThan(0.3);
});

test("a last-instant change of direction cannot redirect a committed stroke", () => {
  const drill = createDoublesDrill("Right");
  while (drill.age < 81)
    advance(drill);
  expect(drill.bot.committed).toBe(true);
  const target = drill.bot.target;
  for (let i = 0; i < 4; i++) {
    advance(drill, 1, 150);
    expect(drill.bot.target).toBe(target);
  }
});

test("leaving a wide ball too late still produces a real miss", () => {
  const drill = createDoublesDrill("Left");
  while (drill.age < 145)
    advance(drill, drill.age >= 52 ? 1 : 0);
  expect(drill.lastHit).toBeUndefined();
  expect(drill.ball.position.z).toBeGreaterThan(2);
});

test("two bots agree on a single lead player before either moves", () => {
  for (const lane of ["Left", "Middle", "Right"] as const) {
    const drill = createDoublesDrill(lane);
    drill.local.player.controller = "bot";
    const left = createTeammate(-1);
    while (drill.age < 60) {
      const ball = drill.age >= 0 ? drill.ball : undefined;
      const a = teammateInput(left, drill.local, drill.mate, ball, false);
      const b = teammateInput(drill.bot, drill.mate, drill.local, ball, false);
      const { player, hand } = drill.local;
      const from = hand.blade;
      const to = stepRallyHand(hand, player, { block: true }, a, left.target ? ball : undefined);
      stepDoublesDrill(drill, { from, to }, b);
    }
    expect([left.role, drill.bot.role].sort()).toEqual(["take", "yield"]);
  }
});
