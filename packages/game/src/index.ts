export type MatchFormat = "singles" | "doubles";

type LocalLineup = { readonly home: readonly ["player"]; readonly away: readonly ["bot"] }
  | { readonly home: readonly ["player", "bot"]; readonly away: readonly ["bot", "bot"] };

export function localLineup(format: MatchFormat): LocalLineup {
  return (
    format === "singles"
      ? { home: ["player"], away: ["bot"] } as const
      : { home: ["player", "bot"], away: ["bot", "bot"] } as const
  );
}

export { createBallPreview, SIMULATION_HZ } from "./preview";
