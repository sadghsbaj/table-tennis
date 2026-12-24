import { MACHINE_OUTLET, type CourtContact } from "@table-tennis/game";

import type { PracticeImpact } from "../rendering/court/practice";

// Four trimmed impacts in a single mono buffer. The first pair are
// table bounces, the second pair rubber hits. One decode per practice view.
const LENGTH = 0.24;
const BANK = new URL("./contacts.wav", import.meta.url);

interface Cue {
  paddle: boolean;
  gain: number;
  rate: number;
  pan: number;
}

export function contactCue(event: PracticeImpact, listenerX: number): Cue | undefined {
  const opening = event === "feed";
  const paddle = opening || event.kind === "paddle";
  if (!paddle && event.kind !== "table" && event.kind !== "edge")
    return;
  const point = opening ? MACHINE_OUTLET : event.point;
  const speed = opening ? 5 : impactSpeed(event);
  if (speed < 0.4)
    return;

  // Distant contacts are softer and closer to the centre of the stereo field.
  const away = point.z < 0;
  const strength = Math.min(1, speed / (paddle ? 10 : 6));
  const level = paddle ? 0.78 : 0.47;
  const balance = (point.x - listenerX) * (away ? 0.45 : 0.8);
  return {
    paddle,
    gain: level * (away ? 0.69 : 1) * Math.sqrt(strength),
    rate: (paddle ? 0.86 : 0.94) + strength * 0.16,
    pan: Math.max(-0.75, Math.min(0.75, balance)),
  };
}

function impactSpeed({ incoming, outgoing, normal }: CourtContact): number {
  const a = incoming.velocity;
  const b = outgoing.velocity;
  return Math.abs((b.x - a.x) * normal.x + (b.y - a.y) * normal.y + (b.z - a.z) * normal.z);
}

export class ContactSounds {
  private context?: AudioContext;
  private bank?: AudioBuffer;
  private tableIndex = 0;
  private paddleIndex = 0;

  // Called directly from the gesture that starts play or enables sound.
  async start(): Promise<void> {
    try {
      if (this.context) {
        await this.context.resume();
        return;
      }
      const context = new window.AudioContext({ latencyHint: "interactive" });
      this.context = context;
      await context.resume();
      const response = await fetch(BANK);
      if (!response.ok)
        throw new Error("Missing practice sounds");
      const bank = await context.decodeAudioData(await response.arrayBuffer());
      if (this.context === context)
        this.bank = bank;
    } catch {
      // A disabled audio device or failed asset must not interrupt practice.
      this.dispose();
    }
  }

  play(hit: PracticeImpact, listenerX: number): void {
    const context = this.context;
    if (!context || !this.bank || context.state !== "running")
      return;
    const cue = contactCue(hit, listenerX);
    if (!cue)
      return;
    const source = context.createBufferSource();
    source.buffer = this.bank;
    source.playbackRate.value = cue.rate;
    const gain = context.createGain();
    gain.gain.value = cue.gain;
    const stereo = context.createStereoPanner();
    stereo.pan.value = cue.pan;
    source.connect(gain).connect(stereo).connect(context.destination);
    const slot = cue.paddle ? 2 + this.paddleIndex++ % 2 : this.tableIndex++ % 2;
    source.start(0, slot * LENGTH, LENGTH);
  }

  dispose(): void {
    void this.context?.close().catch(() => {});
    this.context = undefined;
    this.bank = undefined;
  }
}
