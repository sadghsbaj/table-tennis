<script lang="ts">
  import { onMount } from "svelte";
  import type { Match, Service } from "@table-tennis/game";

  import FlightControls from "./FlightControls.svelte";
  import FpsOverlay from "./FpsOverlay.svelte";
  import PracticeControls from "./PracticeControls.svelte";
  import {
    mountViewer,
    type PracticeHit,
    type SceneViewer,
    type ViewMode,
  } from "./rendering/viewer";
  import Weather from "./Weather.svelte";
  import type { FrameMeter } from "./frame-rate";

  let { mode, latency = false }: { mode: ViewMode; latency?: boolean } = $props();
  const character = $derived(mode === "character");
  const serve = $derived(mode === "serve");
  const match = $derived(mode === "match" || mode === "duel");
  const rally = $derived(mode === "rally" || mode === "doubles" || serve || match);
  let score = $state.raw<Match>();
  const pairDrill = $derived(mode === "pair");
  const machine = $derived(mode === "machine" || pairDrill || rally);
  const titles = {
    match: "Singles",
    duel: new URLSearchParams(location.search).has("net") ? "Network duel" : "Input replay",
    doubles: "Free Doubles",
    pair: "Pair drill",
    serve: "Serve",
    rally: "Rally",
    machine: "Ball machine",
    flight: "Ball flight",
    court: "Table Tennis",
    character: "Table Tennis",
  };
  const title = $derived(latency ? "Latency" : titles[mode]);
  let feed = $state(1);
  let server = $state("");
  let cue = $state("");
  let returns = $state(0);
  let best = $state(0);
  let playerX = $state(0);
  let playerZ = $state(0);
  let manual = $state(false);
  let shot = $state.raw<PracticeHit>();
  let result = $state("");
  let skeleton = $state(false);
  let ready = $state(true);
  let canvas = $state<HTMLCanvasElement>();
  let meter: FrameMeter;
  let viewer = $state.raw<SceneViewer | null>(null);
  let message = $state("");
  let fullscreen = $state(!!document.fullscreenElement);

  function magnitude({ x, y, z }: PracticeHit["outgoing"]["velocity"]): number {
    return Math.hypot(x, y, z);
  }

  function toggleFullscreen(): void {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    change.catch(() => {
      fullscreen = !!document.fullscreenElement;
    });
  }

  function showServe({ server: side, phase, forward }: Service): void {
    const local = side === "player";
    server = local ? "Your serve" : "Bot serve";
    if (phase === "live")
      cue = "";
    else if (!local)
      cue = "Get ready";
    else if (phase === "ready")
      cue = "Click to toss";
    else if (phase === "toss")
      cue = forward ? "Swing ready" : "Swipe forward";
    else
      cue = "Serving";
  }

  onMount(() => {
    if (!canvas)
      return;
    try {
      viewer = mountViewer(
        canvas,
        meter,
        mode,
        (next, hit, outcome, training, team) => {
          score = training?.match;
          returns = team?.returns ?? training?.returns ?? 0;
          best = team?.best ?? training?.best ?? 0;
          if (training?.service)
            showServe(training.service);
          feed = next;
          shot = hit;
          result = outcome;
        },
        (x, z, locked) => {
          playerX = x;
          playerZ = z;
          manual = locked;
        },
      );
      if (!viewer)
        message = "Preview unavailable. This browser needs WebGL 2.";
    } catch (error) {
      message = "The 3D preview could not start.";
      console.error(error);
    }
    return () => viewer?.dispose();
  });
</script>

<svelte:document onfullscreenchange={() => fullscreen = !!document.fullscreenElement} />

<FpsOverlay bind:this={meter} />
<main class={["court", { character, machine }]}>
  <canvas
    bind:this={canvas}
    hidden={!!message}
    aria-label={character
      ? "Player model"
      : match
        ? "Singles match"
        : serve
          ? "Serve practice"
          : rally ? "Rally practice" : machine ? "Ball machine practice" : "Table tennis court"}
  ></canvas>
  <header class={{ flight: mode === "flight", home: mode === "court" }}>
    <h1 class="glass" aria-label={title}>
      <svg viewBox="0 0 42 38" aria-hidden="true">
        <path d="M3 32 14 21l5 5L8 37z" fill="#192e47" />
        <path d="M11 23C6 10 26 0 34 8s-2 28-15 23z" fill="#ff6137" />
        <path d="m11 23 8 8" stroke="#1b304a" stroke-width="4" />
        <circle cx="7" cy="8" r="4.3" fill="#192e47" />
      </svg>
      <span class="title">{title}</span>
    </h1>
    {#if mode === "court" || mode === "rally" || serve}
      <a class="glass practice" href="#match" aria-label="Singles" title="Singles">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 4h10v5c0 8-10 8-10 0zM7 6H3q0 6 5 6m9-6h4q0 6-5 6M12 15v4m-4 1h8" />
        </svg>
        <span>Singles</span>
      </a>
    {/if}
    {#if mode === "doubles"}
      <a class="glass" href="#pair" aria-label="Pair drill">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 13h16v7H4zM3 8h18l-3 5H6zM7 5V4m5 1V3m5 2V4" />
        </svg>
        <span>Pair drill</span>
      </a>
    {/if}
    {#if mode === "court" || mode === "machine" || match || pairDrill}
      <a class="glass" href="#doubles" aria-label="Free Doubles" title="Free Doubles">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="9" cy="8" r="4" />
          <path d="M2 21v-2a6 6 0 0 1 6-5h2a6 6 0 0 1 6 5v2M16 4a4 4 0 0 1 0 8m2 3a5 5 0 0 1 4 5" />
        </svg>
        <span>Doubles</span>
      </a>
    {/if}
    {#if mode === "court" || mode === "machine" || serve || match || latency || pairDrill}
      <a class="glass" href="#rally" aria-label="Rally" title="Rally">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 8h17l-4-4M21 16H4l4 4" />
        </svg>
        <span>Rally</span>
      </a>
    {/if}
    {#if mode === "court" || mode === "rally" || match}
      <a class="glass" href="#serve" aria-label="Serve" title="Serve">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="5" r="3" />
          <path d="M12 16v-5m-3 3 3-3 3 3M3 17q9 7 18 0" />
        </svg>
        <span>Serve</span>
      </a>
    {/if}
    {#if mode === "court" || pairDrill || rally && !match && mode !== "doubles"}
      <a class="glass" href="#machine" aria-label="Ball machine" title="Ball machine">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 13h16v7H4zM3 8h18l-3 5H6zM7 5V4m5 1V3m5 2V4" />
          <circle cx="12" cy="16.5" r="1.5" />
        </svg>
        <span>Ball machine</span>
      </a>
    {/if}
    {#if mode === "court" || latency}
      <a class="glass" href="#duel" aria-label="Input replay">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4" />
        </svg>
        <span>Input replay</span>
      </a>
    {/if}
    {#if mode === "court" || mode === "rally" && !latency || mode === "duel"}
      <a class="glass" href="#latency" aria-label="Latency" title="Latency">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12h5l3-9 4 18 3-9h5" />
        </svg>
        <span>Latency</span>
      </a>
    {/if}
    {#if mode === "court"}
      <a class="glass" href="#flight" aria-label="Ball flight">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 17Q9 -3 18 10" stroke-dasharray="2 3" />
          <circle cx="19" cy="14" r="3" />
        </svg>
        <span class="test-label">Ball flight</span>
      </a>
    {/if}
    {#if import.meta.env.DEV && character}
      <a class="glass" href="/review/" aria-label="Asset review">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10" />
        </svg>
        <span class="test-label">Review</span>
      </a>
    {/if}
    <a
      class="glass"
      href={mode === "court" ? "#character" : "#court"}
      aria-label={mode === "court" ? "Character" : "Court"}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {#if mode !== "court"}
          <path d="M3 19V5h18v14zM12 5v14M3 12h18" />
        {:else}
          <circle cx="12" cy="7" r="4" />
          <path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" />
        {/if}
      </svg>
      <span>{mode === "court" ? "Character" : "Court"}</span>
    </a>
    {#if mode === "flight"}
      <button class="glass" aria-label="Top view" onclick={() => viewer?.overhead()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 17V7h18v10zM12 5v14M6 12h12" />
        </svg>
        <span class="test-label">Top view</span>
      </button>
      <button class="glass" aria-label="Reset view" onclick={() => viewer?.reset()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 10a9 9 0 1 1 2 8M3 4v6h6" />
        </svg>
        <span class="test-label">Reset view</span>
      </button>
    {:else if !machine}
      <a class="glass" href="#controls" aria-label="Paddle test">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="2" width="14" height="20" rx="7" />
          <path d="M12 6v4" />
        </svg>
        <span class="test-label">Paddle test</span>
      </a>
    {/if}
    {#if document.fullscreenEnabled}
      <button
        class="glass expand"
        aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
        onclick={toggleFullscreen}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {#if fullscreen}
            <path d="M3 8h5V3m8 0v5h5m0 8h-5v5M8 21v-5H3" />
          {:else}
            <path d="M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5" />
          {/if}
        </svg>
      </button>
    {/if}
  </header>
  {#if viewer && !character}
    <Weather {viewer} visible={mode === "court" || machine} />
  {/if}
  {#if message}
    <p role="status">{message}</p>
  {:else if machine}
    {#if viewer?.practice && canvas}
      <PracticeControls
        {canvas}
        {latency}
        practice={viewer.practice}
        rally={rally || pairDrill}
        {score}
        {cue}
        {result}
        {serve}
        {feed}
        {playerX}
        {playerZ}
        {manual}
      />
      {#if pairDrill}
        <output class="glass" aria-label="Team return">
          Ball {String(feed).padStart(2, "0")}
          {#if shot}
            <strong>{shot.seat === "home:1" ? "You" : "Partner"}</strong>
          {/if}
          {#if result}
            <span>{result}</span>
          {/if}
        </output>
      {:else if rally && !match}
        <output class="glass score" aria-label="Rally score">
          <small class="count">{serve ? server : "Run " + String(feed).padStart(2, "0")}</small>
          {#if serve && cue}
            <strong>{result || cue}</strong>
          {:else}
            <strong>Returns <em>{returns}</em></strong>
            <span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 4h10v5c0 8-10 8-10 0zM7 6H3q0 6 5 6m9-6h4q0 6-5 6M12 15v4m-4 1h8" />
              </svg>
              Best {best}
            </span>
            {#if result}
              <b class="glass">{result}</b>
            {/if}
          {/if}
        </output>
      {:else if shot}
        <output class="glass" aria-label="Last shot">
          <strong>Last hit</strong>
          {shot.rim ? "Rim" : shot.offset < 0.45 ? "Centre" : "Off-centre"}
          <span>{magnitude(shot.outgoing.velocity).toFixed(1)} m/s</span>
          <span>{(magnitude(shot.outgoing.angularVelocity) / (2 * Math.PI)).toFixed(1)} rev/s</span>
          {#if result}
            <strong class="result">{result}</strong>
          {/if}
        </output>
      {:else if result && !match}
        <output class="glass" aria-label="Last shot"><strong>Miss</strong>{result}</output>
      {/if}
    {/if}
  {:else if mode === "flight"}
    {#if viewer?.flight}
      <FlightControls flight={viewer.flight} />
    {/if}
  {:else}
    {#if character}
      <div class="tools glass">
        <button
          aria-pressed={ready}
          onclick={() => {
            ready = !ready;
            viewer?.pose(ready ? "ready" : "standing");
          }}
        >
          Ready stance
        </button>
        <button
          aria-pressed={skeleton}
          onclick={() => {
            skeleton = !skeleton;
            viewer?.skeleton(skeleton);
          }}
        >
          Skeleton
        </button>
        <button onclick={() => viewer?.focus()}>Face</button>
      </div>
    {/if}
    <footer>
      <span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 8C-1 12 4 17 12 17s13-5 7-9M9 14l3 3-3 3" />
          <circle cx="12" cy="9" r="3" />
        </svg>
        Drag to orbit
      </span>
      <span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6M7 10h6m-3 3V7" />
        </svg>
        <span class="desktop">Scroll to zoom</span> <span class="touch">Pinch to zoom</span>
      </span>
      <button onclick={() => viewer?.reset()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 10a9 9 0 1 1 2 8M3 4v6h6" />
        </svg>
        Reset
      </button>
    </footer>
  {/if}
</main>

<style>
  .court {
    --edge: clamp(0.85rem, 3vw, 2rem);
    position: relative;
    display: grid;
    place-items: center;
    height: 100dvh;
    color: #162d49;
    background: #e7f2ef;
    font-size: 0.9rem;
  }

  .character {
    background: radial-gradient(ellipse at 50% 40%, #fcfdff, #dce8ee 65%, #bccedb);
  }

  .tools {
    position: absolute;
    top: 6rem;
    right: var(--edge);
    display: flex;
    padding: 0.25rem;
  }

  .tools button {
    padding: 0 0.85rem;
    border-radius: 2rem;
  }

  .tools button:hover {
    background: #e7f2ef;
  }

  .tools button[aria-pressed=true] {
    color: white;
    background: #162d49;
  }

  @media (max-width: 900px) {
    .test-label {
      display: none;
    }
    .tools {
      top: auto;
      right: auto;
      bottom: 5rem;
    }
  }

  @media (max-width: 88rem) {
    .home a:not(.practice) span {
      display: none;
    }
  }

  @media (max-width: 42rem) {
    .home .title {
      display: none;
    }
    .home a.glass {
      padding: 0 0.7rem;
    }
  }

  @media (max-width: 28rem) {
    .court:not(.machine) .title, .practice span, .machine a span {
      display: none;
    }
  }

  @media (max-width: 48rem) {
    .machine a span {
      display: none;
    }
  }

  @media (max-width: 35rem) {
    .machine h1, .home h1 {
      display: none;
    }
    .machine header, .home {
      gap: .28rem;
      justify-content: center;
    }
    .machine a.glass, .home a.glass, button.glass.expand {
      width: 2.25rem;
      height: 2.25rem;
      padding: 0;
    }
    .machine a span, .home .practice span {
      display: none;
    }
  }

  @media (max-width: 42rem) and (max-height: 32rem) {
    .machine .title, .machine a span {
      display: none;
    }
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    cursor: grab;
  }

  canvas:active {
    cursor: grabbing;
  }

  .machine canvas {
    cursor: pointer;
  }

  .machine:has(> :global(footer.active)) header {
    display: none;
  }

  .machine:has(> :global(footer.active)) output.glass {
    top: min(var(--edge), 2dvh);
  }

  output.glass {
    position: absolute;
    top: 5.55rem;
    left: var(--edge);
    display: flex;
    gap: 0.6rem;
    align-items: center;
    height: 2rem;
    padding: 0 0.85rem;
    border-color: #ffffff35;
    color: white;
    background: #12263de8;
    font-size: 0.78rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }

  output strong {
    color: #7ef1d8;
  }

  .result {
    padding-left: 0.6rem;
    border-left: 1px solid #ffffff40;
  }

  output span {
    margin: 0;
    color: #ffcd91;
  }

  output.score {
    gap: 0.9rem;
    height: 2.8rem;
    padding: 0 1rem;
    font-size: 0.85rem;
  }

  .score small {
    padding-right: 0.85rem;
    border-right: 1px solid #ffffff40;
    color: #d3e2ef;
    font-size: 0.79rem;
    font-weight: 650;
  }

  .score strong, .score span, .score b {
    display: flex;
    gap: 0.35rem;
    align-items: center;
  }

  .score em {
    min-width: 1ch;
    font-size: 1.3rem;
    font-weight: 850;
    font-style: normal;
  }

  .score b.glass {
    position: absolute;
    top: calc(100% + 0.45rem);
    left: 0;
    width: max-content;
    max-width: calc(100vw - 2 * var(--edge));
    height: auto;
    padding: 0.42rem 0.9rem;
    border-color: #ffffff35;
    background: #12263de8;
    font-size: 0.8rem;
    font-weight: 600;
  }

  header, h1, a, button, footer, footer > span {
    display: flex;
    gap: 0.6rem;
    align-items: center;
  }

  header {
    position: absolute;
    inset: 2.15rem var(--edge) auto;
    pointer-events: none;
  }

  .glass, footer {
    border: 1px solid #ffffff85;
    border-radius: 2rem;
    box-shadow: 0 4px 24px #17263619;
    backdrop-filter: blur(18px);
  }

  .glass {
    box-sizing: border-box;
    height: 2.85rem;
    background: #ffffffdc;
  }

  h1 {
    margin: 0 auto 0 0;
    padding: 0 1.15rem 0 0.8rem;
    font-size: 1.36rem;
    font-weight: 900;
    font-style: italic;
    letter-spacing: -0.055em;
  }

  h1 svg {
    width: 1.95rem;
  }

  a, button {
    justify-content: center;
    padding: 0 1.1rem;
    border: 0;
    color: inherit;
    background: none;
    font: inherit;
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
    pointer-events: auto;
  }

  a:hover, button.glass:hover {
    background: white;
  }

  .practice {
    border-color: #ffffff55;
    color: white;
    background: #12263de8;
  }

  .practice:hover {
    background: #162d49;
  }

  svg:not(h1 svg) {
    width: 1.22rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.9;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .expand {
    flex-shrink: 0;
    width: 2.85rem;
    padding: 0;
  }

  footer {
    position: absolute;
    bottom: var(--edge);
    gap: 1.3rem;
    padding: 0.45rem 0.45rem 0.45rem 1.4rem;
    border-color: #ffffff35;
    color: white;
    background: #12263de3;
    font-size: 0.86rem;
    font-weight: 550;
  }

  footer button {
    height: 2.35rem;
    border-radius: 2rem;
    background: #ffffff21;
  }

  footer button:hover {
    background: #ffffff38;
  }

  .touch {
    display: none;
  }

  @media (pointer: coarse) {
    .touch {
      display: inline;
    }
    .desktop {
      display: none;
    }
  }

  @media (max-width: 40rem) {
    output.glass {
      flex-wrap: wrap;
      gap: 0.25rem 0.5rem;
      max-width: calc(100% - 2 * var(--edge));
      height: auto;
      padding: 0.45rem 0.85rem;
      border-radius: 1rem;
    }
    .score small {
      padding-right: 0.5rem;
    }
    .result {
      width: 100%;
      padding-left: 0;
      border-left: 0;
    }
  }

  @media (max-width: 31rem) {
    header, footer, footer > span, h1, button, a {
      gap: 0.35rem;
    }

    h1 {
      font-size: 1.05rem;
    }
    h1 svg {
      width: 1.45rem;
    }
    .glass, footer button {
      padding: 0 0.7rem;
    }
    .expand {
      padding: 0;
    }
    .court, footer {
      font-size: 0.75rem;
    }
    footer {
      gap: 0.7rem;
      padding-left: 0.85rem;
    }
    footer > span svg {
      display: none;
    }
  }

  @media (max-width: 52rem) {
    .home a.glass, .home button.glass.expand {
      flex-shrink: 1;
      min-width: 0;
      padding-inline: 0.3rem;
    }
  }

  @media (max-width: 35rem) {
    .home a.glass, .home button.glass.expand {
      aspect-ratio: 1;
      height: auto;
      padding: 0;
    }
  }

  @media (max-width: 22rem) {
    header {
      gap: 0.25rem;
    }
    a.glass, h1.glass {
      padding: 0 0.55rem;
    }
  }

  @media (max-height: 36rem) {
    output.score {
      gap: 0.6rem;
      height: 2rem;
      padding: 0 0.7rem;
    }

    .score small {
      display: none;
    }
  }

  @media (max-width: 24rem) {
    .machine:has(> :global(footer.active)) output.glass {
      top: 2.15rem;
    }
  }

  @media (min-width: 500px) and (max-height: 360px) {
    header.flight {
      inset: 0.4rem 5.2rem auto 0.6rem;
      gap: 0.35rem;
    }

    .flight .glass {
      height: 2.25rem;
      padding: 0 0.7rem;
    }

    .flight h1 {
      font-size: 1.05rem;
    }
  }
</style>
