<script lang="ts">
  import { onMount } from "svelte";

  import { ContactSounds } from "../audio/contacts";
  import { createFrameMeter } from "../frame-rate";
  import { InputBuffer, movementKeys } from "../input/buffer";
  import { mountViewer, type SceneViewer } from "../rendering/viewer";
  import type { Weather } from "../rendering/court/weather";

  let { weather, view, paused, sensitivity, automatic, onmanual, volume }: {
    weather: Weather;
    view: "machine" | "serve" | "rally";
    paused: boolean;
    sensitivity: number;
    automatic: boolean;
    onmanual: () => void;
    volume: number;
  } = $props();

  let canvas: HTMLCanvasElement;
  let viewer = $state.raw<SceneViewer | null>();
  const input = new InputBuffer();
  const sounds = new ContactSounds();
  let manual = false;

  // Keep the normal cursor usable for fullscreen and the pause menu.
  function move(event: PointerEvent): void {
    if (!paused && event.target === canvas)
      input.push({
        kind: "motion",
        time: event.timeStamp,
        dx: event.movementX * sensitivity,
        dy: event.movementY * sensitivity,
      });
  }

  function key(event: KeyboardEvent): void {
    if (paused || !movementKeys.has(event.code))
      return;
    event.preventDefault();
    if (!event.repeat)
      input.push({
        kind: "key",
        time: event.timeStamp,
        code: event.code,
        down: event.type === "keydown",
      });
  }

  function button(event: MouseEvent): void {
    if (paused || event.target !== canvas)
      return;
    if (event.button === 0)
      input.push({ kind: "primary", time: event.timeStamp, down: event.type === "mousedown" });
    if (event.button === 2 && event.type === "mousedown") {
      onmanual();
      input.push({ kind: "flip", time: event.timeStamp });
    }
  }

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
    practice.setInput({
      step(time) {
        if (paused)
          return;
        const sample = input.consume(time);
        if (!automatic && !manual)
          sample.paddle.flip = true;
        manual ||= !!sample.paddle.flip;
        return sample;
      },
      reset: () => input.clear(),
      skipTo: (time) => input.skipTo(time),
    });
    return () => {
      sounds.dispose();
      viewer?.dispose();
    };
  });

  $effect(() => {
    input.clear();
    viewer?.practice?.setPaused(paused);
  });

  $effect(() => sounds.setVolume(volume / 100));

  $effect(() => {
    if (!paused && automatic && manual) {
      viewer?.practice?.restart();
      manual = false;
    }
  });
</script>

<svelte:window
  onpointermove={move}
  onmousedown={button}
  onmouseup={button}
  onkeydown={key}
  onkeyup={key}
  oncontextmenu={(event) => {
    if (!paused)
      event.preventDefault();
  }}
/>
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
