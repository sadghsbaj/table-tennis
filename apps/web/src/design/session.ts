import type { MatchOptions, ServeMode, Training } from "@table-tennis/game";

import type { Weather } from "../rendering/court/weather";

export interface Session {
  view: "match" | "serve" | "rally" | "machine";
  weather: Weather;
  block: boolean;
  alternate?: boolean;
  serve?: ServeMode;
  match?: MatchOptions;
}

export function promptFor(training?: Training): string {
  if (!training)
    return "";
  const { match, service, outcome } = training;
  if (outcome === "Let")
    return "Let · Replay serve";
  if (outcome)
    return match ? match.point === "player" ? "Your point" : "Bot point" : "";
  if (!service || service.phase === "live")
    return "";
  if (service.server === "bot")
    return "Bot serves";
  if (service.phase === "ready")
    return "Click to toss";
  return service.phase === "toss" && !service.forward ? "Swipe forward" : "";
}

export interface Preferences {
  volume: number;
  muted: boolean;
  sensitivity: number;
  automatic: boolean;
}

const storageKey = "table-tennis.preferences";
const defaults: Preferences = { volume: 65, muted: false, sensitivity: 1, automatic: true };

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
      return { volume, muted, sensitivity, automatic };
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
