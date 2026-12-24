import { missedTable, type CourtContact } from "@table-tennis/game";
import type { Vector3 } from "three";

import type { FlightPath, Launch } from "./trajectory";

type Shot = Extract<Launch, { kind: "shot" }>;

const flat: Shot = { kind: "shot", speed: 4.5, angle: 20, topspin: 0, sidespin: 0 };

// Only the launch changes. Moving a slider can turn any example into another outcome.
export const shots: { name: string; launch: Shot }[] = [
  { name: "Shot", launch: { ...flat, topspin: 30 } },
  { name: "Net", launch: { ...flat, speed: 4, angle: 15, topspin: 10 } },
  { name: "Net cord", launch: { ...flat, speed: 4, angle: 17, topspin: 5 } },
  {
    name: "Post",
    launch: { ...flat, speed: 4, angle: 15, topspin: 50, origin: { x: 0.9, z: 1.15, heading: 0 } },
  },
  { name: "Edge", launch: { ...flat, origin: { x: 0.3, z: 1.15, heading: -0.279 } } },
  { name: "Side", launch: { ...flat, origin: { x: 1.15, z: 1.15, heading: 0.213 } } },
  { name: "Wide", launch: { ...flat, origin: { x: 0.3, z: 1.15, heading: -0.335 } } },
  {
    name: "Long",
    launch: { ...flat, speed: 5, angle: 26, origin: { x: 0.3, z: 0.65, heading: -0.13 } },
  },
];

function netResult({ impact, landing, miss }: FlightPath): string {
  const label = impact?.kind === "cord" ? "Cord" : impact?.kind === "post" ? "Post" : "Net";
  if (landing)
    return label + (landing.position.z < 0 ? " · in" : " · short");
  return miss ? label + " · out" : label;
}

export function shotResult(path: FlightPath): string {
  const { impact, landing, miss } = path;
  if (path.contacts.some((hit) => hit.kind === "side") && !landing)
    return "Out · side";
  if (path.net && impact?.kind !== "table" && impact?.kind !== "edge")
    return netResult(path);
  if (miss)
    return "Out · " + miss;
  if (landing?.kind === "edge")
    return "Edge · in";
  return landing && landing.position.z > 0 ? "Short" : "In";
}

function landingLabel(z: number, net: boolean): string {
  if (z < 0)
    return `${Math.round(-100 * z)} cm past net`;
  return net ? "Net" : "Too short";
}

// Only report events that have reached the screen. A cord can still drop in.
export function returnResult(
  contacts: readonly CourtContact[],
  strike: number,
  time: number,
  position: Vector3,
): string {
  let net = false;
  for (const hit of contacts) {
    if (hit.time <= strike || hit.time > time)
      continue;
    if (hit.kind === "side")
      return "Out · side";
    if (hit.kind === "table" || hit.kind === "edge")
      return landingLabel(hit.point.z, net);
    net = true;
  }
  const miss = missedTable(position);
  if (miss)
    return position.z < 0 ? "Out · " + miss : "Too short";
  return net ? "Net" : "";
}
