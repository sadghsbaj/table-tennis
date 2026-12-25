<script lang="ts">
  import { onMount } from "svelte";

  import { ContactSounds } from "../audio/contacts";
  import { createFrameMeter } from "../frame-rate";
  import { bindControls, type Controls } from "../input/controls";
  import { mountViewer, type SceneViewer } from "../rendering/viewer";
  import type { Weather } from "../rendering/court/weather";

  let { weather, view, paused, sensitivity, automatic, onmanual, onpause, volume }: {
    weather: Weather;
    view: "machine" | "serve" | "rally";
    paused: boolean;
    sensitivity: number;
    automatic: boolean;
    onmanual: () => void;
    onpause: (denied: boolean) => void;
    volume: number;
  } = $props();

  let canvas: HTMLCanvasElement;
  let viewer = $state.raw<SceneViewer | null>();
  let controls: Controls | undefined;
  const sounds = new ContactSounds();
  let manual = false;

  onMount(() => {
    viewer = mountViewer(canvas, createFrameMeter(() => {}), view, () => {}, () => {});
    viewer?.weather(weather);
    const practice = viewer?.practice;
    if (!practice)
      return;

    void sounds.start().then(() => sounds.setVolume(volume / 100));
    practice.setImpactListener((hit, offset) => {
      if (volume && !paused)
        sounds.play(hit, offset);
    });
    practice.setStepListener((step) => {
      if (volume && !paused)
        sounds.footfall(step);
    });
    practice.setPaused(true);
    controls = bindControls(
      canvas,
      {
        sensitivity: () => sensitivity,
        status(state) {
          practice.setPaused(state !== "active");
          if (state === "idle" || state === "denied")
            onpause(state === "denied");
        },
        tick(sample) {
          if (sample.paddle.flip)
            onmanual();
          if (!automatic && !manual)
            sample.paddle.flip = true;
          manual ||= !!sample.paddle.flip;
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

  $effect(() => sounds.setVolume(volume / 100));

  $effect(() => {
    if (paused) {
      controls?.reset();
      return;
    }
    if (automatic && manual) {
      viewer?.practice?.restart();
      manual = false;
    }
    controls?.activate();
  });
</script>

<canvas bind:this={canvas} class={{ paused }} aria-label="Court preview"></canvas>
{#if viewer === null}
  <p>WebGL 2 unavailable</p>
{/if}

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
