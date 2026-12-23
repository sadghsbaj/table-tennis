<script lang="ts">
  import { onMount } from "svelte";

  import { createRenderer, type PreviewRenderer } from "./rendering/renderer";

  let canvas: HTMLCanvasElement;
  let message = $state("");

  onMount(() => {
    const target = canvas;
    let renderer: PreviewRenderer | null = null;
    let observer: ResizeObserver | undefined;
    let density: MediaQueryList | undefined;

    function cleanup(): void {
      observer?.disconnect();
      density?.removeEventListener("change", onDensityChange);
      target.removeEventListener("webglcontextrestored", redraw);
      renderer?.dispose();
      renderer = null;
    }

    function fail(error: unknown): void {
      cleanup();
      message = "The 3D preview could not start.";
      console.error(error);
    }

    function redraw(): void {
      if (!renderer)
        return;
      try {
        const { width, height } = target.getBoundingClientRect();
        renderer.resize(width, height, window.devicePixelRatio);
        renderer.render();
      } catch (error) {
        fail(error);
      }
    }

    function watchDensity(): void {
      const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      query.addEventListener("change", onDensityChange, { once: true });
      density = query;
    }

    function onDensityChange(): void {
      if (!renderer)
        return;
      watchDensity();
      redraw();
    }

    try {
      renderer = createRenderer(target);
      if (!renderer) {
        message = "3D preview unavailable. This browser needs WebGL 2.";
        return;
      }
      watchDensity();
      target.addEventListener("webglcontextrestored", redraw);
      // The first observation draws the initial frame.
      observer = new ResizeObserver(redraw);
      observer.observe(target);
      return cleanup;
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

  .preview:has(canvas:not([hidden]))::after {
    content: "";
    position: absolute;
    bottom: -3%;
    width: min(60%, 22svh);
    height: 9%;
    background: radial-gradient(ellipse, #021a1ab3, transparent 70%);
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
