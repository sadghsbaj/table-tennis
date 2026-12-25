import type { SeatId } from "./paddle-contact";

export type Side = "player" | "bot";
export type Difficulty = "Easy" | "Medium" | "Hard";

export interface MatchOptions {
  difficulty: Difficulty;
  first: Side;
}

export interface Match extends MatchOptions {
  player: number;
  bot: number;
  server: Side;
  botServes: number;
  point?: Side;
  winner?: Side;
}

export function startMatch(options: MatchOptions): Match {
  return { ...options, player: 0, bot: 0, server: options.first, botServes: 0 };
}

export function opposite(side: Side): Side {
  return side === "player" ? "bot" : "player";
}

// One game to eleven. The point winner never determines who serves next.
// A let replays the same ball, including the bot's placement.
export function awardPoint(match: Match, point: Side): Match {
  if (match.winner)
    return match;
  const next = { ...match, point };
  next[point]++;
  if (match.server === "bot")
    next.botServes++;
  const { player, bot } = next;
  if (next[point] >= 11 && Math.abs(player - bot) >= 2)
    next.winner = point;
  else if (Math.min(player, bot) >= 10 || (player + bot) % 2 === 0)
    next.server = opposite(match.server);
  return next;
}

// Both teams start with their first seat. After two service turns the
// second seats take over. From deuce every point is a whole turn.
export function servingSeat(match: Match): SeatId {
  const total = match.player + match.bot;
  const points = total - Number(!!match.winner);
  const turn = points < 20 ? Math.floor(points / 2) : 10 + points - 20;
  const seat = turn % 4 < 2 ? 1 : 2;
  return match.server === "player" ? `home:${seat}` : `away:${seat}`;
}
