import { defaults, type Preferences } from "../design/session";

import { ContactSounds, fetchSamples } from "./contacts";
import { MusicPlayer, type Scene } from "./music";

const UI_BANK = new URL("./interface.wav", import.meta.url);

// Start, duration (seconds) and relative level in the stereo UI bank.
const cues = {
  hover: [0, .032, .33],
  click: [.11, .072, .67],
  start: [.21, .52, .57],
  back: [.81, .082, .64],
  on: [.91, .115, .65],
  off: [1.11, .115, .65],
  segment: [1.31, .062, .57],
  pause: [1.41, .34, .51],
  resume: [1.81, .3, .48],
  reset: [2.21, .24, .61],
  win: [2.51, 1.6, .69],
  lose: [4.21, 1.3, .63],
} as const;

type Cue = keyof typeof cues;

function bus(context: AudioContext, output: AudioNode): GainNode {
  const node = context.createGain();
  node.gain.value = 0;
  node.connect(output);
  return node;
}

function graph(context: AudioContext): {
  master: GainNode;
  game: GainNode;
  ui: GainNode;
  music: GainNode;
} {
  const master = bus(context, context.destination);
  return {
    master,
    game: bus(context, master),
    ui: bus(context, master),
    music: bus(context, master),
  };
}

export class Mixer {
  readonly contacts = new ContactSounds();
  private context?: AudioContext;
  private buses?: ReturnType<typeof graph>;
  private preload?: Promise<ArrayBuffer | undefined>;
  private bank?: AudioBuffer;
  private music?: MusicPlayer;
  private scene: Scene = { track: "blue", mode: "menu" };
  private levels: Preferences = defaults;
  private lastHover = -Infinity;
  private pending?: { cue: Cue; time: number };

  // One context for the entire game, created inside the first user gesture.
  unlock(): void {
    try {
      if (!this.context) {
        const context = new AudioContext({ latencyHint: "interactive" });
        this.context = context;
        this.buses = graph(context);
        void this.load(context);
        void this.contacts.start(context, this.buses.game);
        try {
          this.music = new MusicPlayer(context, this.buses.music);
        } finally {
          this.apply();
        }
      } else {
        if (this.context.state !== "running")
          void this.context.resume().catch(() => {});
        this.music?.unlock();
      }
    } catch {
      // Audio may be unavailable. Input and gameplay must still work.
    }
  }

  private async load(context: AudioContext): Promise<void> {
    try {
      const bytes = await this.preload ?? await fetchSamples(UI_BANK);
      this.preload = undefined;
      const bank = await context.decodeAudioData(bytes);
      if (this.context !== context)
        return;
      this.bank = bank;
      const pending = this.pending;
      this.pending = undefined;
      if (pending && performance.now() - pending.time < 210)
        this.play(pending.cue);
    } catch {
      // A missing UI bank does not disable music or court sounds.
    }
  }

  update(settings: Preferences, scene: Scene): void {
    this.levels = { ...settings };
    this.scene = scene;
    // Warm up the first click without opening an audio device or starting music.
    if (!this.context && !settings.muted && settings.volume && settings.uiVolume)
      this.preload ??= fetchSamples(UI_BANK).catch(() => undefined);
    this.apply();
  }

  private apply(): void {
    const { context, buses, levels } = this;
    if (!context || !buses)
      return;
    const master = levels.muted || document.hidden ? 0 : levels.volume / 100;
    const now = context.currentTime;
    buses.master.gain.setTargetAtTime(master, now, .012);
    buses.game.gain.setTargetAtTime(levels.gameVolume / 100, now, .01);
    buses.ui.gain.setTargetAtTime(levels.uiVolume / 100, now, .01);
    buses.music.gain.setTargetAtTime(levels.musicVolume / 100, now, .025);
    this.music?.update(this.scene, !!master && !!levels.musicVolume);
  }

  play(cue: Cue): void {
    const { context, buses, bank, levels } = this;
    if (!context || !buses || document.hidden || levels.muted || !levels.volume || !levels.uiVolume)
      return;
    const time = performance.now();
    if (!bank) {
      if (cue !== "hover")
        this.pending = { cue, time };
      return;
    }
    if (cue === "hover" && time - this.lastHover < 110)
      return;
    this.lastHover = time;
    const [offset, length, level] = cues[cue];
    const source = context.createBufferSource();
    source.buffer = bank;
    const volume = context.createGain();
    volume.gain.value = level;
    source.connect(volume).connect(buses.ui);
    source.start(0, offset, length);
  }

  private control(event: MouseEvent): void {
    const button = event.target instanceof Element ? event.target.closest("button:enabled") : null;
    if (!button)
      return;
    if (button.getAttribute("role") === "switch") {
      const wasOn = button.getAttribute("aria-checked") === "true";
      requestAnimationFrame(() => this.play(wasOn ? "off" : "on"));
    } else if (button.getAttribute("aria-pressed") === "false")
      this.play("segment");
    else if (button.getAttribute("data-cue") === "back")
      this.play("back");
    else if (button.getAttribute("data-cue") === "click")
      this.play("click");
  }

  mount(): () => void {
    const controller = new AbortController();
    const options = { signal: controller.signal, capture: true };
    const unlock = (): void => this.unlock();
    window.addEventListener("pointerdown", unlock, options);
    window.addEventListener("keydown", unlock, options);
    window.addEventListener(
      "click",
      (event) => {
        unlock();
        this.control(event);
      },
      options,
    );
    window.addEventListener(
      "pointerover",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element) || event.pointerType !== "mouse")
          return;
        const button = target.closest("button:enabled");
        if (
          button && !(event.relatedTarget instanceof Node && button.contains(event.relatedTarget))
        )
          this.play("hover");
      },
      options,
    );
    window.addEventListener(
      "focusin",
      (event) => {
        if (
          event.target instanceof HTMLButtonElement &&
          event.target.matches("nav button:focus-visible")
        )
          this.play("hover");
      },
      options,
    );
    document.addEventListener("visibilitychange", () => this.apply(), options);
    return () => {
      controller.abort();
      this.music?.dispose();
      this.contacts.dispose();
      void this.context?.close().catch(() => {});
      this.context = undefined;
      this.bank = undefined;
      this.buses = undefined;
    };
  }
}
