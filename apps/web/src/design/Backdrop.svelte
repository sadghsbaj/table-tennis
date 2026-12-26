<script lang="ts">
  import { onMount } from "svelte";
  import type { Appearance } from "@table-tennis/game";

  import type { Weather } from "../rendering/court/weather";

  import { mountBackdrop } from "./still-life";

  let { weather, active, still, editing, paddle, unavailable }: {
    weather: Weather;
    active: boolean;
    still: boolean;
    editing: boolean;
    paddle: Appearance["paddle"];
    unavailable: () => void;
  } = $props();
  let canvas: HTMLCanvasElement;
  let scene = $state.raw<ReturnType<typeof mountBackdrop>>();
  onMount(() => {
    scene = mountBackdrop(canvas);
    if (!scene)
      unavailable();
    return () => scene?.dispose();
  });
  $effect(() => scene?.change(weather));
  $effect(() => scene?.equip(paddle));
  $effect(() => scene?.setMode(active, still, editing));
</script>

<div class={["landscape", { bright: weather === "Sunny" && !editing }]} aria-hidden="true">
  <canvas bind:this={canvas}></canvas>
</div>

<style>
  .landscape, canvas, .landscape::before, .landscape::after {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .landscape {
    overflow: hidden;
    background: linear-gradient(145deg, #76cfc9, #235ba0 60%, #1c2f59);
    animation: enter .36s ease-out;
  }

  @keyframes enter {
    from {
      opacity: 0;
    }
  }

  canvas {
    filter: saturate(1.11);
  }

  .landscape::before, .landscape::after {
    content: "";
    z-index: 1;
  }

  .landscape::before {
    backdrop-filter: blur(4px);
    mask-image: linear-gradient(black 31%, transparent 48%);
  }

  .landscape::after {
    background:
      linear-gradient(90deg, #071629bb, #0b1c364a 40%, transparent 65%),
      linear-gradient(0deg, #030f28a8, transparent 26%, transparent 78%, #061b3826);
  }

  .bright::before {
    background: linear-gradient(
        118deg,
        transparent 52%,
        #fff5b522 55%,
        #fff8d34a 66%,
        transparent 66.8%,
        transparent 68%,
        #fff9d439 68.6%,
        transparent 72%
      );
  }

  .bright::after {
    background:
      radial-gradient(ellipse at 73% 4%, #fffaca85, transparent 39%),
      linear-gradient(90deg, #071629bb, #0b1c364a 40%, transparent 65%),
      linear-gradient(0deg, #030f28a8, transparent 26%, transparent 78%, #061b3826);
  }
</style>
