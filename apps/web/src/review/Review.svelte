<script lang="ts">
  import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

  import FpsOverlay from "../FpsOverlay.svelte";
  import { disposeModel } from "../rendering/court/model";
  import type { FrameMeter } from "../frame-rate";

  import { angles, inspectModel, type ModelViewer } from "./model";

  let { assets }: { assets: { name: string; url: string }[] } = $props();
  let selected = $state(location.hash.slice(1));
  const asset = $derived(
    assets.find((item) => encodeURIComponent(item.name) === selected) ?? assets.at(0),
  );
  const model = $derived(asset?.name.endsWith(".glb"));
  let canvas: HTMLCanvasElement;
  let meter: FrameMeter;
  let viewer = $state.raw<ModelViewer>();
  let error = $state("");
  let clips = $state<{ name: string; duration: number }[]>([]);
  let clip = $state(0);
  const currentClip = $derived(clips.at(clip));
  let playing = $state(true);
  let time = $state(0);
  let speed = $state(1);
  let bones = $state(false);

  $effect(() => {
    error = "";
    if (!asset || !model)
      return;
    let active = true;
    let instance: ModelViewer | undefined;
    new GLTFLoader()
      .loadAsync(asset.url)
      .then((gltf) => {
        if (!active) {
          disposeModel(gltf.scene);
          return;
        }
        try {
          instance = inspectModel(canvas, gltf, meter, (seconds) => time = seconds);
          clips = gltf.animations.map(
            (animation, index) => ({
              name: animation.name || "Clip " + (index + 1),
              duration: animation.duration,
            }),
          );
          clip = 0;
          speed = 1;
          playing = true;
          bones = false;
          viewer = instance;
        } catch (reason) {
          disposeModel(gltf.scene);
          throw reason;
        }
      })
      .catch(() => {
        if (active)
          error = "Could not open this model. Check the GLB export and WebGL 2 support.";
      });
    return () => {
      active = false;
      instance?.dispose();
      viewer = undefined;
    };
  });
</script>

<svelte:window onhashchange={() => selected = location.hash.slice(1)} />

<main>
  <header>
    <a class="glass" href="/lab#character" aria-label="Back to character">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20 12H4m7-7-7 7 7 7" />
      </svg>
      <span>Character</span>
    </a>
    <h1>Asset review</h1>
    {#if asset}
      <select
        class="glass"
        aria-label="Review file"
        value={asset.name}
        onchange={(event) => location.hash = encodeURIComponent(event.currentTarget.value)}
      >
        {#each assets as item (item.name)}
          <option value={item.name}>{item.name}</option>
        {/each}
      </select>
    {/if}
  </header>
  <section aria-label="Preview">
    {#if !asset}
      <div>
        <h2>No exports yet</h2>
        <p>Save a GLB, PNG, JPG or WebP to <code>apps/web/review/exports/</code>.</p>
      </div>
    {:else if model}
      <FpsOverlay bind:this={meter} />
      <canvas
        bind:this={canvas}
        aria-label="3D model"
        style:visibility={viewer ? "visible" : "hidden"}
      ></canvas>
      {#if !viewer && !error}
        <p role="status">Loading model…</p>
      {/if}
    {:else}
      <img src={asset.url} alt={asset.name} onerror={() => error = "Could not load this image."} />
    {/if}
    {#if error}
      <p role="alert">{error}</p>
    {/if}
  </section>
  {#if viewer}
    <footer>
      {#if currentClip}
        <div class="glass playback">
          <select
            aria-label="Animation"
            value={clip}
            onchange={(event) => {
              clip = Number(event.currentTarget.value);
              viewer?.playback.clip(clip);
              playing = true;
            }}
          >
            {#each clips as animation, index (index)}
              <option value={index}>{animation.name}</option>
            {/each}
          </select>
          <button onclick={() => viewer?.playback.play(playing = !playing)}>
            {playing ? "Pause" : "Play"}
          </button>
          <select
            aria-label="Playback speed"
            value={speed}
            onchange={(event) => {
              speed = Number(event.currentTarget.value);
              viewer?.playback.speed(speed);
            }}
          >
            {#each [0.25, 0.5, 1] as rate (rate)}
              <option value={rate}>{rate}×</option>
            {/each}
          </select>
          <div class="timeline">
            <input
              type="range"
              aria-label="Animation time"
              min="0"
              max={currentClip.duration}
              step="0.001"
              value={time}
              oninput={(event) => {
                playing = false;
                viewer?.playback.seek(event.currentTarget.valueAsNumber);
              }}
            />
            <span>{time.toFixed(2)} / {currentClip.duration.toFixed(2)} s</span>
          </div>
        </div>
      {/if}
      <div class="views">
        {#each angles as view (view.name)}
          <button onclick={() => viewer?.view(view.angle)}>{view.name}</button>
        {/each}
        {#if viewer.hasBones}
          <button aria-pressed={bones} onclick={() => viewer?.bones(bones = !bones)}>
            Skeleton
          </button>
        {/if}
      </div>
    </footer>
  {/if}
</main>

<style>
  main {
    display: grid;
    grid-template-rows: auto 1fr auto;
    box-sizing: border-box;
    height: 100dvh;
    padding: 2rem clamp(0.7rem, 3vw, 2rem) 1.4rem;
    color: #162d49;
    background: radial-gradient(ellipse at 50% 40%, #fcfdff, #dce8ee 65%, #bccedb);
    font: 0.9rem system-ui, sans-serif;
  }

  header, footer, a, .glass, .views {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  h1 {
    margin: 0 auto 0 0.5rem;
    font-size: 1.35rem;
    font-style: italic;
    letter-spacing: -0.04em;
  }

  .glass, .views {
    padding: 0.3rem;
    border: 1px solid #ffffff85;
    border-radius: 2rem;
    box-shadow: 0 4px 24px #17263619;
    background: #ffffffdc;
    backdrop-filter: blur(18px);
  }

  .views {
    border-color: #ffffff35;
    color: white;
    background: #12263de8;
  }

  a, button, select {
    border: 0;
    border-radius: 2rem;
    color: inherit;
    background: none;
    font: inherit;
    font-weight: 650;
    text-decoration: none;
    cursor: pointer;
  }

  a.glass, select.glass {
    box-sizing: border-box;
    height: 2.85rem;
    padding: 0 1rem;
  }

  button, select {
    max-width: 46vw;
    height: 2.35rem;
    padding: 0 1rem;
  }

  button:hover, button[aria-pressed=true] {
    background: #ffffff30;
  }

  .glass button {
    min-width: 5.3em;
    background: #e2f2ef;
  }

  .playback {
    box-sizing: border-box;
    width: min(100%, 44rem);
  }

  .timeline {
    display: flex;
    flex: 1;
    gap: 0.8rem;
    align-items: center;
    padding-right: 1rem;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 1.8rem;
    accent-color: #087c78;
    cursor: pointer;
  }

  svg {
    width: 1.2rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
  }

  section {
    position: relative;
    display: grid;
    place-items: center;
    text-align: center;
  }

  canvas, img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  canvas {
    cursor: grab;
  }

  canvas:active {
    cursor: grabbing;
  }

  footer {
    flex-wrap: wrap;
    justify-content: center;
  }

  @media (max-width: 680px) {
    main {
      font-size: 0.78rem;
    }
    a span {
      display: none;
    }
    h1 {
      margin-left: 0;
      font-size: 1rem;
    }
    button, select, select.glass, a.glass {
      padding: 0 0.55rem;
    }
    .views {
      flex-wrap: wrap;
      gap: 0;
      justify-content: center;
    }
    .playback {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      gap: 0.1rem;
      border-radius: 1.4rem;
    }
    .timeline {
      grid-column: 1 / -1;
      padding: 0 0.55rem;
    }
  }
</style>
