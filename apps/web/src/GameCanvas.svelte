<script lang="ts">
  import { createBallPreview, type BallPreview } from "@table-tennis/game";
  import { onMount } from "svelte";

  import { startPreviewLoop } from "./preview-loop";
  import { createRenderer } from "./rendering/renderer";

  let { preview = createBallPreview("singles") }: { preview?: BallPreview } = $props();
  let canvas: HTMLCanvasElement;
  let message = $state("");

  function fail(error: unknown): void {
    message = "The 3D preview could not start.";
    console.error(error);
  }

  onMount(() => {
    try {
      const renderer = createRenderer(canvas);
      if (!renderer) {
        message = "3D preview unavailable. This browser needs WebGL 2.";
        return;
      }

      return startPreviewLoop(canvas, renderer, () => preview, fail);
    } catch (error) {
      fail(error);
    }
  });
</script>

<div class="preview">
  <canvas bind:this={canvas} hidden={!!message} aria-label="Orange table tennis ball"></canvas>
  {#if message}
    <p role="status">{message}</p>
  {/if}
</div>

<style>
  .preview {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    height: clamp(9rem, min(35svh, 85vw), 22rem);
  }

  canvas {
    position: absolute;
    width: 100%;
    height: 100%;
  }

  p {
    max-width: 24ch;
  }

  @media (max-height: 31rem) and (min-aspect-ratio: 3/2) {
    .preview {
      grid-row: 1 / 4;
      height: 72svh;
    }
  }
</style>
