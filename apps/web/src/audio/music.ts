import type { Session } from "../design/session";

export const tracks = {
  blue: {
    file: new URL("./music/blue-skies.mp3", import.meta.url),
    title: "Blue Skies",
    tail: 3.2,
  },
  snow: {
    file: new URL("./music/first-snow.mp3", import.meta.url),
    title: "First Snow",
    tail: 3.9,
  },
  wave: {
    file: new URL("./music/chill-wave.mp3", import.meta.url),
    title: "Chill Wave",
    tail: 2.4,
  },
  groove: {
    file: new URL("./music/smooth-lovin.mp3", import.meta.url),
    title: "Smooth Lovin",
    tail: 2.8,
  },
};

type Track = keyof typeof tracks;

export interface Scene {
  track: Track;
  mode: "menu" | "match" | "pause" | "result";
}

function selection(menu: string, weather: string, view?: Session["view"]): Track {
  if (view === "duel" || !view && menu === "Multiplayer")
    return "wave";
  if (view === "rally" || view === "serve" || view === "machine" || !view && menu === "Training")
    return "groove";
  if ((view || menu === "Singleplayer") && weather !== "Sunny" && weather !== "Random")
    return "snow";
  return "blue";
}

export function musicScene(page: string, menu: string, weather: string, session?: Session): Scene {
  const track = selection(menu, session?.weather ?? weather, session?.view);
  if (!session)
    return { track, mode: "menu" };
  if (page === "Playing")
    return { track, mode: "match" };
  return { track, mode: page === "Result" ? "result" : "pause" };
}

const modes = {
  menu: { level: 1, cutoff: 20000 },
  match: { level: 0.12, cutoff: 20000 },
  pause: { level: 0.55, cutoff: 850 },
  result: { level: 0.3, cutoff: 20000 },
};

// Keep playback in media elements. Only short effects need decoded PCM in JS.
class Deck {
  readonly media = new Audio();
  private gain: GainNode;
  private source: MediaElementAudioSourceNode;
  private timer = 0;
  track?: Track;
  private audible = false;

  constructor(context: AudioContext, output: AudioNode) {
    this.media.preload = "none";
    this.gain = context.createGain();
    this.gain.gain.value = 0;
    this.source = context.createMediaElementSource(this.media);
    this.source.connect(this.gain).connect(output);
    this.media.ontimeupdate = () => this.wrap();
    this.media.onended = () => this.wrap();
  }

  private fade(level: number, time: number): void {
    this.gain.gain.setTargetAtTime(level, this.gain.context.currentTime, time);
  }

  private silence(): void {
    const now = this.gain.context.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(0, now);
  }

  // The masters fade out and include several seconds of silence. Seek
  // inside the quiet tail and fade back up, even on a delayed timeupdate.
  private wrap(): void {
    if (!this.audible || !this.track || !Number.isFinite(this.media.duration))
      return;
    if (this.media.duration - this.media.currentTime > tracks[this.track].tail)
      return;
    this.silence();
    this.media.currentTime = 0;
    if (this.media.paused)
      void this.media.play().catch(() => {});
    this.fade(1, 0.24);
  }

  play(track: Track): Promise<void> {
    clearTimeout(this.timer);
    if (this.track !== track) {
      this.track = track;
      this.audible = false;
      this.silence();
      this.media.src = tracks[track].file.href;
    }
    return this.media.play();
  }

  show(): void {
    this.audible = true;
    this.fade(1, 0.28);
  }

  hide(): void {
    this.audible = false;
    this.fade(0, 0.16);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.media.pause(), 950);
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.track = undefined;
    this.media.ontimeupdate = this.media.onended = null;
    this.media.pause();
    this.media.removeAttribute("src");
    this.media.load();
    this.source.disconnect();
    this.gain.disconnect();
  }
}

export class MusicPlayer {
  private filter: BiquadFilterNode;
  private modeGain: GainNode;
  private mode?: Scene["mode"];
  private decks: [Deck, Deck];
  private active?: Deck;
  private target?: Track;
  private timer = 0;
  private revision = 0;
  private blocked = false;

  constructor(context: AudioContext, output: AudioNode) {
    this.modeGain = context.createGain();
    this.filter = context.createBiquadFilter();
    this.filter.Q.value = -3;
    this.filter.connect(this.modeGain).connect(output);
    this.decks = [new Deck(context, this.filter), new Deck(context, this.filter)];
  }

  update(scene: Scene, enabled: boolean): void {
    if (this.mode !== scene.mode) {
      this.mode = scene.mode;
      const { level, cutoff } = modes[scene.mode];
      const now = this.filter.context.currentTime;
      this.filter.frequency.setTargetAtTime(cutoff, now, .085);
      this.modeGain.gain.setTargetAtTime(level, now, scene.mode === "match" ? .105 : .18);
    }
    const next = enabled ? scene.track : undefined;
    if (this.target === next)
      return;
    this.target = next;
    this.blocked = false;
    clearTimeout(this.timer);
    const revision = ++this.revision;
    if (!next) {
      for (const deck of this.decks)
        deck.hide();
      return;
    }
    // Brief visits and fast changes of weather should not fetch another song.
    this.timer = window.setTimeout(
      () => void this.switchTo(next, revision),
      this.active ? 320 : 100,
    );
  }

  // Some browsers require play() itself to run in a user gesture.
  unlock(): void {
    if (this.blocked && this.target) {
      this.blocked = false;
      void this.switchTo(this.target, this.revision);
    }
  }

  private deckFor(next: Track): Deck {
    if (this.active?.track === next)
      return this.active;
    const [a, b] = this.decks;
    return this.active === a ? b : a;
  }

  private async switchTo(next: Track, revision: number): Promise<void> {
    const deck = this.deckFor(next);
    try {
      await deck.play(next);
    } catch (error) {
      if (revision === this.revision) {
        this.blocked = error instanceof DOMException && error.name === "NotAllowedError";
        if (!this.blocked)
          this.target = undefined;
      }
      return;
    }
    if (revision !== this.revision) {
      if (deck.track === next && deck !== this.active && this.target !== next)
        deck.hide();
      return;
    }
    // Keep the current song audible until the incoming stream is playing.
    if (this.active && this.active !== deck)
      this.active.hide();
    this.active = deck;
    deck.show();
  }

  dispose(): void {
    this.revision++;
    clearTimeout(this.timer);
    for (const deck of this.decks)
      deck.dispose();
  }
}
