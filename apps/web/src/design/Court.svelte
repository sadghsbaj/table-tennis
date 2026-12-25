<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { Match } from "@table-tennis/game";

  import { ContactSounds } from "../audio/contacts";
  import { createFrameMeter } from "../frame-rate";
  import { bindControls, type Controls } from "../input/controls";
  import { mountViewer, type SceneViewer } from "../rendering/viewer";

  import { promptFor, type Preferences, type Session } from "./session";

  let { session, paused, settings, onpause, onscore, onmanual, unavailable }: {
    session: Session;
    paused: boolean;
    settings: Preferences;
    onpause: (denied: boolean) => void;
    onscore: (score: Match | undefined, cue: string) => void;
    onmanual: () => void;
    unavailable: () => void;
  } = $props();

  const labels = {
    match: "Singles match",
    machine: "Ball machine",
    serve: "Serve practice",
    rally: "Rally",
  };
  let canvas: HTMLCanvasElement;
  let viewer: SceneViewer | null;
  let controls: Controls | undefined;
  const sounds = new ContactSounds();
  const volume = $derived(settings.muted ? 0 : settings.volume / 100);

  function configure(next: Session): void {
    viewer?.weather(next.weather);
    const practice = viewer?.practice;
    practice?.restart({ block: next.block }, next.alternate, next.serve, next.match);
    practice?.setAutomatic(settings.automatic);
    practice?.setPaused(true, false);
  }

  onMount(() => {
    viewer = mountViewer(
      canvas,
      createFrameMeter(() => {}),
      session.view,
      (_, _hit, _result, training) => {
        if (viewer)
          onscore(training?.match, promptFor(training));
      },
      () => {},
    );
    const practice = viewer?.practice;
    if (!practice) {
      unavailable();
      return;
    }
    void sounds.start().then(() => sounds.setVolume(volume));
    practice.setImpactListener((hit, offset) => {
      if (volume && !paused)
        sounds.play(hit, offset);
    });
    practice.setStepListener((step) => {
      if (volume && !paused)
        sounds.footfall(step);
    });
    controls = bindControls(
      canvas,
      {
        sensitivity: () => settings.sensitivity,
        status(state) {
          practice.setPaused(state !== "active", false);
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
      practice.setInput(undefined);
      controls?.dispose();
      sounds.dispose();
      viewer?.dispose();
    };
  });

  // Starting another game reuses the loaded hall, rig and audio graph.
  $effect(() => {
    const next = session;
    untrack(() => configure(next));
  });
  $effect(() => sounds.setVolume(volume));
  $effect(() => viewer?.practice?.setAutomatic(settings.automatic));
  $effect(() => {
    if (paused)
      controls?.reset();
    else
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
    animation: court-in .32s ease-out;
  }

  @keyframes court-in {
    from {
      opacity: 0;
    }
  }

  .paused {
    filter: blur(8px) brightness(.58);
  }
</style>
