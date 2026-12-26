import { afterEach, expect, test, vi } from "vitest";

import { changed, defaults, readPreferences, savePreferences } from "./session";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("existing players keep their old settings and get the default mix", () => {
  const old = { volume: 39, muted: true, sensitivity: 1.15, automatic: false, showFps: true };
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(old) });
  expect(readPreferences()).toEqual({ ...defaults, ...old });
});

test("each mix channel can be silenced, saved and reset independently", () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: store.get.bind(store), setItem: store.set.bind(store) });
  for (const key of ["musicVolume", "uiVolume", "gameVolume"]) {
    const mix = { ...defaults, [key]: 0 };
    savePreferences(mix);
    expect(readPreferences()).toEqual(mix);
    expect(changed(readPreferences())).toBe(true);
  }
  savePreferences({ ...defaults, musicVolume: 500, uiVolume: -1, gameVolume: 40 });
  expect(readPreferences()).toEqual({ ...defaults, gameVolume: 40 });
  savePreferences({ ...defaults });
  expect(changed(readPreferences())).toBe(false);
});
