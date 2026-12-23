<script lang="ts">
  import { createBallPreview, type BallPreview, type TickInput } from "@table-tennis/game";
  import { onMount } from "svelte";

  import FpsOverlay from "./FpsOverlay.svelte";
  import { bindControls, type Capture, type Controls } from "./input/controls";
  import InputField from "./InputField.svelte";
  import { startPreviewLoop } from "./preview-loop";
  import { createRenderer } from "./rendering/renderer";
  import type { FrameMeter } from "./frame-rate";

  let { preview = createBallPreview("singles") }: { preview?: BallPreview } = $props();
  let canvas: HTMLCanvasElement;
  let meter: FrameMeter;
  let controls: Controls | undefined;
  let message = $state("");
  let capture = $state<Capture>("idle");
  let sensitivity = $state(1);
  let right = $state(0);
  let forward = $state(0);
  let held = $state(false);
  let x = $state(0);
  let y = $state(0);

  function status(state: Capture): void {
    capture = state;
    x = 0;
    y = 0;
    right = 0;
    forward = 0;
    held = false;
  }

  function tick({ movement, paddle, primary }: TickInput): void {
    // The test surface has a fixed virtual size independent of the viewport.
    x = Math.max(-1, Math.min(1, x + paddle.right / 260));
    y = Math.max(-1, Math.min(1, y - paddle.forward / 130));
    right = movement.right;
    forward = movement.forward;
    held = primary.held;
  }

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

      controls = bindControls(canvas, { sensitivity: () => sensitivity, status, tick });
      return startPreviewLoop(canvas, renderer, controls, meter, () => preview, fail);
    } catch (error) {
      fail(error);
    }
  });
</script>

<FpsOverlay bind:this={meter} />
<div class="preview">
  <button
    type="button"
    hidden={!!message}
    aria-label="Test paddle controls"
    onclick={() => controls?.activate()}
  >
    <span class="surface">
      <canvas bind:this={canvas} hidden={!!message} aria-label="Orange table tennis ball"></canvas>
      {#if capture === "active"}
        <InputField {x} {y} {held} />
      {/if}
    </span>
    {#if capture === "active"}
      <span class="hint">Move mouse to aim · Esc to exit</span>
    {:else if capture === "denied"}
      <span class="hint">Mouse capture blocked · Click to retry</span>
    {:else}
      <span class="hint"
        >{capture === "pending" ? "Connecting mouse…" : "Click to test paddle"}</span
      >
    {/if}
  </button>
  {#if message}
    <p role="status">{message}</p>
  {:else if capture === "active"}
    <div class="axes" aria-label="Movement direction">
      <kbd class={{ on: right < 0 }}>A</kbd> <kbd class={{ on: forward > 0 }}>W</kbd>
      <kbd class={{ on: forward < 0 }}>S</kbd> <kbd class={{ on: right > 0 }}>D</kbd>
      <span>or arrow keys</span>
    </div>
  {:else}
    <label>
      Sensitivity <input type="range" min="0.25" max="3" step="0.05" bind:value={sensitivity} />
      <strong>{sensitivity.toFixed(2)}×</strong>
    </label>
  {/if}
</div>

<style>
  .preview {
    display: grid;
    gap: 0.6rem;
    place-items: center;
    width: 100%;
    font-size: 0.875rem;
  }

  button {
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: 1rem;
    color: inherit;
    background: transparent;
    font: inherit;
    cursor: pointer;
  }

  .surface {
    position: relative;
    display: block;
    height: clamp(9rem, min(32svh, 75vw), 22rem);
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .hint {
    display: inline-block;
    margin-top: 0.75rem;
    color: #fff9e8;
    font-weight: 700;
  }

  button:hover .hint {
    color: #ffbc80;
  }

  label, .axes {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    min-height: 1.75rem;
    color: #c1e3d8;
  }

  input {
    width: min(28vw, 8rem);
    accent-color: #ffad63;
    cursor: pointer;
  }

  strong {
    width: 5ch;
    font-variant-numeric: tabular-nums;
  }

  kbd {
    width: 1.65rem;
    border: 1px solid #ffffff50;
    border-radius: 0.35rem;
    font-weight: 700;
    line-height: 1.5rem;
  }

  .on {
    color: #103c37;
    background: #ffad63;
  }

  p {
    max-width: 24ch;
  }

  @media (max-height: 31rem) and (min-aspect-ratio: 3/2) {
    .preview {
      grid-row: 1 / 4;
    }

    .surface {
      height: 55svh;
    }
  }
</style>
