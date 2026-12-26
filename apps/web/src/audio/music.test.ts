import { expect, test } from "vitest";

import type { Session } from "../design/session";

import { musicScene } from "./music";

test("settings keep the track of the menu underneath", () => {
  expect(musicScene("Settings", "Play", "Snow")).toEqual({ track: "blue", mode: "menu" });
  expect(musicScene("Settings", "Training", "Rain").track).toBe("groove");
  expect(musicScene("Settings", "Multiplayer", "Sunny").track).toBe("wave");
  expect(musicScene("Settings", "Singleplayer", "Rain").track).toBe("snow");
  expect(musicScene("Singleplayer", "Singleplayer", "Random").track).toBe("blue");
});

test("the actual sky decides the singleplayer theme for the entire match", () => {
  const game: Session = { view: "doubles", weather: "Cloudy", block: true };
  const scene = (page: string) => musicScene(page, page, "Random", game);
  expect(scene("Playing")).toEqual({ track: "snow", mode: "match" });
  expect(scene("Paused")).toEqual({ track: "snow", mode: "pause" });
  expect(scene("Settings")).toEqual(scene("Paused"));
  expect(scene("Result")).toEqual({ track: "snow", mode: "result" });
  game.view = "match";
  game.weather = "Sunny";
  expect(scene("Playing")).toEqual({ track: "blue", mode: "match" });
});

test("training and online themes stay independent of the selected weather", () => {
  const theme = (view: Session["view"]) =>
    musicScene("Playing", "Playing", "Random", { view, weather: "Snow", block: false }).track;
  expect(theme("duel")).toBe("wave");
  expect(theme("machine")).toBe("groove");
  expect(theme("rally")).toBe("groove");
  expect(theme("serve")).toBe("groove");
});
