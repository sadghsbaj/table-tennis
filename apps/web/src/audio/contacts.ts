import { MACHINE_OUTLET, type CourtContact } from "@table-tennis/game";

import type { PracticeImpact } from "../rendering/court/practice";
import type { Footfall } from "../rendering/court/steps";

import { createHall } from "./hall";

// Mono samples in 240 ms slots. Keep optional foley independent of the
// original contact bank so a missing file cannot silence the rally.
const LENGTH = 0.24;
const CONTACTS = new URL("./contacts.wav", import.meta.url);
const COURT = new URL("./court.wav", import.meta.url);
const SLOTS = {
  table: [0, 1],
  paddle: [2, 3],
  step: [0, 1, 2],
  squeak: [3, 4],
  net: [5, 6],
  body: [7, 8],
} as const;

interface Cue {
  sound: keyof typeof SLOTS;
  away: boolean;
  gain: number;
  rate: number;
  pan: number;
}

const materials = {
  paddle: ["paddle", 0.79, 0.81],
  table: ["table", 0.46, 0.92],
  edge: ["table", 0.51, 1.12],
  side: ["table", 0.39, 0.78],
  post: ["table", 0.45, 1.33],
  cord: ["net", 0.35, 1.04],
  net: ["net", 0.24, 0.65],
  body: ["body", 0.36, 0.74],
} as const;

function pan(offset: number, away: boolean): number {
  return Math.max(-0.75, Math.min(0.75, offset * (away ? 0.45 : 0.8)));
}

type Contact = Pick<CourtContact, "kind" | "point" | "normal" | "incoming" | "outgoing">;
export function contactCue(event: Contact | "feed", listenerX: number): Cue | undefined {
  const opening = event === "feed";
  const point = opening ? MACHINE_OUTLET : event.point;
  const speed = opening ? 5 : impactSpeed(event);
  if (speed < 0.4)
    return;
  const [sound, level, pitch] = materials[opening ? "paddle" : event.kind];
  const away = point.z < 0;
  // Leave headroom for a drive above the speed of a routine block.
  const strength = Math.min(1, speed / (sound === "paddle" ? 15 : 7));
  return {
    sound,
    away,
    gain: level * (away ? 0.72 : 1) * Math.sqrt(strength),
    rate: pitch + strength * (sound === "paddle" ? 0.31 : 0.17),
    pan: pan(point.x - listenerX, away),
  };
}

function impactSpeed({ incoming, outgoing, normal }: Contact): number {
  const a = incoming.velocity;
  const b = outgoing.velocity;
  return Math.abs((b.x - a.x) * normal.x + (b.y - a.y) * normal.y + (b.z - a.z) * normal.z);
}

export async function fetchSamples(url: URL): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error("Missing audio samples");
  return response.arrayBuffer();
}

async function decode(context: AudioContext, url: URL): Promise<AudioBuffer> {
  return context.decodeAudioData(await fetchSamples(url));
}

export class ContactSounds {
  private context?: AudioContext;
  private ownsContext = false;
  private hall?: ReturnType<typeof createHall>;
  private bank?: AudioBuffer;
  private court?: AudioBuffer;
  private readonly counts = { paddle: 0, table: 0, net: 0, body: 0, step: 0, squeak: 0 };

  // Called directly from the gesture that starts play or enables sound.
  async start(shared?: AudioContext, output?: AudioNode): Promise<void> {
    let context = this.context;
    try {
      if (context) {
        await context.resume();
        return;
      }
      this.ownsContext = !shared;
      context = shared ?? new window.AudioContext({ latencyHint: "interactive" });
      this.context = context;
      await context.resume();
      if (this.context !== context)
        return;
      this.hall = createHall(context, output);
      const foley = decode(context, COURT).catch(() => undefined);
      const bank = await decode(context, CONTACTS);
      if (this.context === context)
        this.bank = bank;
      const court = await foley;
      if (this.context === context)
        this.court = court;
    } catch {
      if (context === this.context)
        this.dispose();
    }
  }

  setMuted(muted: boolean): void {
    this.setVolume(muted ? 0 : 1);
  }

  setVolume(level: number): void {
    if (this.context && this.hall)
      this.hall.master.gain.setTargetAtTime(level, this.context.currentTime, 0.005);
  }

  play(hit: PracticeImpact, listenerX: number): void {
    const cue = contactCue(hit, listenerX);
    if (cue)
      this.trigger(cue);
  }

  footfall({ away, offset, effort, skid }: Footfall): void {
    const position = pan(offset, away);
    const level = away ? 0.52 : 1;
    this.trigger({
      sound: "step",
      away,
      pan: position,
      gain: level * (0.055 + effort * 0.16),
      rate: 1.13 - effort * 0.16,
    });
    if (skid > 0)
      this.trigger({
        sound: "squeak",
        away,
        pan: position,
        gain: level * 0.16 * Math.sqrt(skid),
        rate: 1.07 - skid * 0.26,
      });
  }

  private trigger({ sound, away, rate, pan, gain }: Cue): void {
    const context = this.context;
    const bank = sound === "paddle" || sound === "table" ? this.bank : this.court;
    if (!context || !this.hall || !bank || context.state !== "running")
      return;
    const choices = SLOTS[sound];
    const index = this.counts[sound]++;
    const slot = choices[index % choices.length] ?? choices[0];
    const source = context.createBufferSource();
    source.buffer = bank;
    source.playbackRate.value = rate * (1 + 0.027 * Math.sin(index * 2.4));
    const volume = context.createGain();
    volume.gain.value = gain;
    const stereo = context.createStereoPanner();
    stereo.pan.value = pan;
    source.connect(volume).connect(stereo).connect(away ? this.hall.far : this.hall.near);
    source.start(0, slot * LENGTH, LENGTH);
  }

  dispose(): void {
    if (this.ownsContext)
      void this.context?.close().catch(() => {});
    this.hall?.master.disconnect();
    this.context = undefined;
    this.hall = undefined;
    this.bank = undefined;
    this.court = undefined;
  }
}
