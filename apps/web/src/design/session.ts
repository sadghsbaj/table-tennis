import type { MatchOptions, SeatTicket, ServeMode } from "@table-tennis/game";

import type { Weather } from "../rendering/court/weather";

export interface Session {
  view: "match" | "doubles" | "serve" | "rally" | "machine" | "duel";
  ticket?: SeatTicket;
  weather: Weather;
  block: boolean;
  alternate?: boolean;
  serve?: ServeMode;
  match?: MatchOptions;
}

export interface Preferences {
  volume: number;
  muted: boolean;
  sensitivity: number;
  automatic: boolean;
  showFps: boolean;
}

const storageKey = "table-tennis.preferences";
export const defaults: Readonly<Preferences> = {
  volume: 65,
  muted: false,
  sensitivity: 1,
  automatic: true,
  showFps: false,
};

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
      return { volume, muted, sensitivity, automatic, showFps: saved.showFps === true };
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
