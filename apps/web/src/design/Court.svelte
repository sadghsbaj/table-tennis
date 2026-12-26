<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { Match } from "@table-tennis/game";

  import { bindControls, type Controls } from "../input/controls";
  import { mountViewer, type SceneViewer } from "../rendering/viewer";
  import type { ContactSounds } from "../audio/contacts";
  import type { FrameMeter } from "../frame-rate";
  import type { DuelClient } from "../online/client";

  import { type Preferences, type Session } from "./session";

  let {
    session,
    sounds,
    paused,
    result,
    settings,
    meter,
    onready,
    onpause,
    onscore,
    onnetwork,
    onclient,
    onmanual,
    unavailable,
  }: {
    session: Session;
    sounds: ContactSounds;
    paused: boolean;
    result: boolean;
    settings: Preferences;
    meter?: FrameMeter;
    onready: () => void;
    onpause: (denied: boolean) => void;
    onscore: (score: Match | undefined) => void;
    onmanual: () => void;
    onnetwork: (live: boolean, connected: boolean, error: string) => void;
    onclient: (client: DuelClient) => void;
    unavailable: () => void;
  } = $props();

  const labels = {
    match: "Singles match",
    duel: "Online match",
    doubles: "Doubles match",
    machine: "Ball machine",
    serve: "Serve practice",
    rally: "Rally",
  };
  let canvas: HTMLCanvasElement;
  let viewer: SceneViewer | null;
  let controls: Controls | undefined;
  let releasedAt = -Infinity;
  const volume = $derived(!settings.muted && settings.volume && settings.gameVolume);

  // Hold the final image during the fade without rendering two halls.
  export function freeze(): void {
    const net = viewer?.practice?.duel?.network;
    if (net)
      net.client.changed = undefined;
    viewer?.suspend();
  }

  function configure(next: Session): void {
    viewer?.weather(next.weather);
    const practice = viewer?.practice;
    if (!next.ticket)
      practice?.restart({ block: next.block }, next.alternate, next.serve, next.match);
    practice?.setAutomatic(settings.automatic);
    practice?.setPaused(true, false);
  }

  onMount(() => {
    let firstFrame = true;
    viewer = mountViewer(
      canvas,
      {
        frame(timestamp) {
          if (!paused)
            meter?.frame(timestamp);
          if (firstFrame) {
            firstFrame = false;
            onready();
          }
        },
        reset() {
          meter?.reset();
        },
      },
      session.view,
      (_, _hit, _result, training, team) => {
        if (viewer)
          onscore(team?.match ?? training?.match);
      },
      () => {},
      session.ticket,
      session.look,
    );
    const practice = viewer?.practice;
    if (!practice) {
      unavailable();
      return;
    }
    const net = practice.duel?.network;
    if (net) {
      onclient(net.client);
      net.client.changed = () => {
        if (net.client.resets)
          onscore(net.score);
        onnetwork(net.client.playing, net.client.connected, net.client.error);
      };
    }
    practice.setImpactListener((hit, offset) => {
      if (volume && !paused)
        sounds.play(hit, offset);
    });
    practice.setStepListener((step) => {
      if (volume && !paused)
        sounds.footfall(step);
    });
    let disposed = false;
    controls = bindControls(
      canvas,
      {
        sensitivity: () => settings.sensitivity,
        status(state) {
          if (disposed)
            return;
          practice.setPaused(state !== "active", false);
          if (state === "idle" && !paused)
            releasedAt = performance.now();
          if (state === "idle" || state === "denied")
            onpause(state === "denied");
        },
        tick(sample) {
          if (sample.paddle.flip)
            onmanual();
        },
      },
    );
    practice.setInput(controls);
    return () => {
      disposed = true;
      if (net) {
        net.client.changed = undefined;
        net.dispose();
      }
      practice.setInput(undefined);
      controls?.dispose();
      viewer?.dispose();
    };
  });

  // Starting another game reuses the loaded hall, rig and audio graph.
  $effect(() => {
    const next = session;
    untrack(() => configure(next));
  });
  // Keep the partner's point reaction running on the result screen.
  $effect(() => viewer?.setStill(paused && !result));
  $effect(() => viewer?.practice?.setAutomatic(settings.automatic));
  $effect(() => {
    if (paused) {
      controls?.reset();
      return;
    }
    // Browser Escape releases capture independently of our pause button. Chrome
    // refuses an immediate new request. Only wait after that external release.
    const wait = releasedAt + 1350 - performance.now();
    if (wait > 0) {
      const timer = window.setTimeout(() => controls?.activate(), wait);
      return () => clearTimeout(timer);
    }
    controls?.activate();
  });
</script>

<canvas bind:this={canvas} class={{ paused }} aria-label={labels[session.view]}></canvas>

<style>
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    transition: filter .25s;
  }

  .paused {
    filter: blur(8px) brightness(.58);
  }
</style>
