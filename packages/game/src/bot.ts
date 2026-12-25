import { SIMULATION_HZ, type Vector3 } from "./world";
import type { Difficulty } from "./match";

export interface Bot {
  difficulty: "Medium" | "Hard";
  floor: number;
  load: number;
  last: number;
  x: number;
  speed: number;
}

export function createBot(difficulty: Difficulty = "Easy"): Bot | undefined {
  if (difficulty !== "Easy")
    return {
      difficulty,
      floor: difficulty === "Hard" ? 0.857 : 0.877,
      load: 0,
      last: 0,
      x: 0,
      speed: 0,
    };
}

interface Response {
  lane: number;
  drive: number;
  delay: number;
  punch: number;
  drift: number;
  reaction: number;
}

// Seconds of recovery matter more than shot count. A change of ends
// costs a step, while a familiar pace makes the first read quicker.
export function readShot(
  bot: Bot,
  position: Vector3,
  incoming: number,
  age: number,
  ticks: number,
  run: number,
  returns: number,
  observedTicks = 0,
): Response {
  const hard = bot.difficulty === "Hard";
  const { x, y } = position;
  const seconds = ticks / SIMULATION_HZ;
  const since = Math.max(0, age + ticks - bot.last) / SIMULATION_HZ;
  const fatigue = bot.load * Math.exp(-since / 2.35);
  const change = x - bot.x;
  const reach = Math.abs(x) + 0.55 * Math.abs(change) * Math.exp(-since / 1.2);
  const surprise = bot.last ? Math.max(0, incoming - bot.speed) * 0.006 : 0;
  // The initial read can overlap watching a teammate. Choosing a stroke,
  // moving into place and recovering still cost real time after that.
  const overlap = Math.min(0.025, observedTicks / SIMULATION_HZ);
  const reaction = (hard ? 0.085 : 0.115) - overlap + surprise + fatigue * 0.14;
  const needed = reaction + (hard ? 0.12 : 0.13) + reach * (hard ? 0.21 : 0.26);
  const reserve = seconds - needed;
  const pressure = Math.max(0, 0.63 - seconds) * 2.4 + reach * 0.38;
  bot.load = fatigue + pressure;
  bot.x = x;
  bot.last = age + ticks;
  bot.speed = incoming;

  // Aim into space when balanced. A rushed block is shorter and safer.
  const balance = Math.max(0, Math.min(1, reserve / 0.25));
  const opening = Math.max(0, Math.min(1, (y - 0.91) * 6));
  const attack = balance * (0.45 + 0.55 * opening);
  const rhythm = Math.sin(run * 2.4 + returns * 1.89);
  const lane = (hard ? 0.46 : 0.29) * rhythm * (0.5 + 0.5 * balance) - 0.14 * x;
  const intent = Math.cos(returns * 2.1 + run);
  const drive = attack * (hard ? 0.69 : 0.34) * (0.72 + 0.28 * intent);

  // An attacking player caught short can compress the backswing into a
  // punch block. It buys time but leaves less room to cushion the ball.
  const late = Math.max(0, Math.round(-reserve * SIMULATION_HZ));
  const commit = Math.max(0, intent);
  const delay = Math.max(0, late - Math.round((hard ? 10 : 8) * commit));
  const punch = commit * Math.min(1, late / 7) * (hard ? 1 : 1.16);
  // When stretched across the table the hand trails the change of lane.
  const stretch = Math.max(0, Math.min(1, (late - 4) / 8));
  const drift = (hard ? 0.08 : 0.09) * stretch * Math.tanh(2.5 * change);
  return { lane, drive, delay, punch, drift, reaction };
}
