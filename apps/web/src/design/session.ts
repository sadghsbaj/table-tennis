import type { Appearance, MatchOptions, SeatTicket, ServeMode } from "@table-tennis/game";

import type { Weather } from "../rendering/court/weather";

export interface Session {
  view: "match" | "doubles" | "serve" | "rally" | "machine" | "duel";
  ticket?: SeatTicket;
  look?: Appearance;
  weather: Weather;
  block: boolean;
  alternate?: boolean;
  serve?: ServeMode;
  match?: MatchOptions;
}

export interface Preferences {
  volume: number;
  gameVolume: number;
  uiVolume: number;
  musicVolume: number;
  muted: boolean;
  sensitivity: number;
  automatic: boolean;
  showFps: boolean;
  showNetwork: boolean;
  recordNetwork: boolean;
}

const storageKey = "table-tennis.preferences";
export const defaults: Readonly<Preferences> = {
  volume: 65,
  gameVolume: 100,
  uiVolume: 55,
  musicVolume: 50,
  muted: false,
  sensitivity: 1,
  automatic: true,
  showFps: false,
  showNetwork: false,
  recordNetwork: false,
};

function level(value: number | undefined, fallback: number): number {
  return typeof value === "number" && value >= 0 && value <= 100 ? value : fallback;
}

export function changed(settings: Preferences): boolean {
  return (Object.keys(defaults) as (keyof Preferences)[]).some(
    (key) => settings[key] !== defaults[key],
  );
}

export function readPreferences(): Preferences {
  try {
    const saved: Partial<Preferences> = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    const { volume, muted, sensitivity, automatic } = saved;
    if (
      typeof volume === "number" &&
      volume >= 0 &&
      volume <= 100 &&
      typeof sensitivity === "number" &&
      sensitivity >= 0.25 &&
      sensitivity <= 3 &&
      typeof muted === "boolean" &&
      typeof automatic === "boolean"
    )
      return {
        volume,
        muted,
        sensitivity,
        automatic,
        showFps: saved.showFps === true,
        showNetwork: saved.showNetwork === true,
        recordNetwork: saved.recordNetwork === true,
        gameVolume: level(saved.gameVolume, defaults.gameVolume),
        uiVolume: level(saved.uiVolume, defaults.uiVolume),
        musicVolume: level(saved.musicVolume, defaults.musicVolume),
      };
  } catch {
    // A private window may block storage.
  }
  return { ...defaults };
}

export function savePreferences(settings: Preferences): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings));
  } catch {
    // Keep using the session values.
  }
}
