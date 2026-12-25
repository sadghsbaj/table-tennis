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
  late: number;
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
): Response {
  const hard = bot.difficulty === "Hard";
  const { x, y } = position;
  const seconds = ticks / SIMULATION_HZ;
  const since = Math.max(0, age + ticks - bot.last) / SIMULATION_HZ;
  const fatigue = bot.load * Math.exp(-since / 2.35);
  const reach = Math.abs(x) + 0.55 * Math.abs(x - bot.x) * Math.exp(-since / 1.2);
  const surprise = bot.last ? Math.max(0, incoming - bot.speed) * 0.006 : 0;
  const reaction = (hard ? 0.085 : 0.115) + surprise + fatigue * 0.14;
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
  const drive = attack * (hard ? 0.69 : 0.34) * (0.72 + 0.28 * Math.cos(returns * 2.1 + run));
  return { lane, drive, late: Math.max(0, -reserve), reaction };
}
