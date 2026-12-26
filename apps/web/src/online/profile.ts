import { decodeLook, defaultLook, encodeLook, type Appearance } from "@table-tennis/game";

import { onlineUrl } from "./social";

// Vite has no authenticated profile service. Keep each simulated account
// separate, including two stand-ins sharing a browser on the same PC.
function localKey(): string {
  return "table-tennis.character." + onlineUrl("/online").searchParams.get("player");
}

async function request(character?: string): Promise<unknown> {
  const response = await fetch(
    character ? "/api/me/character" : "/api/me",
    {
      method: character ? "PUT" : "GET",
      headers: character ? { "Content-Type": "application/json" } : undefined,
      body: character ? JSON.stringify({ character }) : undefined,
      signal: AbortSignal.timeout(7000),
    },
  );
  if (!response.ok)
    throw new Error("Profile unavailable");
  const data = await response.json();
  if (data.character !== null && typeof data.character !== "string")
    throw new Error("Invalid profile");
  return data.character;
}

export async function readLook(): Promise<Appearance> {
  const saved = import.meta.env.DEV ? localStorage.getItem(localKey()) : await request();
  return decodeLook(saved) ?? defaultLook;
}

export async function saveLook(look: Appearance): Promise<void> {
  const code = encodeLook(look);
  if (import.meta.env.DEV)
    localStorage.setItem(localKey(), code);
  else if (await request(code) !== code)
    throw new Error("Profile not saved");
}
