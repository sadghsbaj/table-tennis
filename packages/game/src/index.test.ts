import { expect, test } from "vitest";

import { localLineup } from "./index";

test("singles pits the local player against one bot", () => {
  expect(localLineup("singles")).toEqual({ home: ["player"], away: ["bot"] });
});

test("doubles gives the local player a bot partner and two opponents", () => {
  expect(localLineup("doubles")).toEqual({
    home: ["player", "bot"],
    away: ["bot", "bot"],
  });
});
