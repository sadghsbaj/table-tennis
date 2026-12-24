<script lang="ts">
  import { FOOTWORK } from "@table-tennis/game";
  import { onMount } from "svelte";

  import { bindControls, type Capture, type Controls } from "./input/controls";
  import type { Practice } from "./rendering/court/practice";

  let { canvas, practice, feed, playerX, playerZ, manual }: {
    canvas: HTMLCanvasElement;
    practice: Practice;
    feed: number;
    playerX: number;
    playerZ: number;
    manual: boolean;
  } = $props();
  let paused = $state(false);
  let capture = $state<Capture>("idle");
  let sensitivity = $state(1);
  let settings = $state(false);
  let controls: Controls;

  function activate(): void {
    settings = false;
    controls.activate();
  }

  function toggle(): void {
    paused = !paused;
    practice.setPaused(paused);
  }

  function restart(): void {
    paused = false;
    practice.restart();
  }

  function shortcut(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat)
      return;
    if (event.code === "Space") {
      event.preventDefault();
      toggle();
    } else if (event.code === "KeyR")
      restart();
  }

  onMount(() => {
    controls = bindControls(
      canvas,
      {
        sensitivity: () => sensitivity,
        status: (state) => capture = state,
      },
    );
    practice.setInput(controls);
    canvas.addEventListener("click", activate);
    return () => {
      canvas.removeEventListener("click", activate);
      practice.setInput(undefined);
      controls.dispose();
    };
  });
</script>

<svelte:window onkeydown={shortcut} />

<footer class={{ active: capture === "active" }}>
  <span class="count">Ball {String(feed).padStart(2, "0")}</span>
  {#if capture === "active"}
    <span>
      <kbd>WASD</kbd>Move
      <svg class="stance" viewBox="0 0 74 30" role="img" aria-label="Player position">
        <rect x="1" y="1" width="72" height="28" rx="6" fill="#ffffff0d" />
        <path d="M37 1v28M1 15h72" stroke-dasharray="2 3" />
        <circle
          cx={37 + 30 * playerX / FOOTWORK.halfWidth}
          cy={6 + 18 * (playerZ - FOOTWORK.near) / (FOOTWORK.far - FOOTWORK.near)}
          r="3.6"
          fill="#7ef1d8"
          stroke="none"
        />
      </svg>
    </span>
    <span>
      <kbd>RMB</kbd>Flip <span class={{ mode: true, manual }}>{manual ? "Manual" : "Auto"}</span>
    </span>
    <span><kbd>Space</kbd>{paused ? "Resume" : "Pause"}</span>
    <span class="restart"><kbd>R</kbd>Restart</span>
    <span class="release"><kbd>Esc</kbd>Release</span>
  {:else}
    <button class="control" disabled={capture === "pending"} onclick={activate}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="2" width="14" height="20" rx="7" />
        <path d="M12 6v4" />
      </svg>
      {capture === "pending"
        ? "Connecting…"
        : capture === "denied" ? "Retry mouse" : "Control paddle"}
    </button>
    <button
      class="play"
      aria-keyshortcuts="Space"
      title="Pause or resume feed (Space)"
      onclick={toggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {#if paused}
          <path d="M6 4v16l13-8z" />
        {:else}
          <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
        {/if}
      </svg>
      {paused ? "Resume" : "Pause"}
    </button>
    <button aria-keyshortcuts="r" title="Restart (R)" onclick={restart}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 10a9 9 0 1 1 2 8M3 4v6h6" />
      </svg>
      Restart
    </button>
    <button
      class="tune"
      title="Mouse sensitivity"
      aria-label="Mouse sensitivity"
      aria-expanded={settings}
      onclick={() => settings = !settings}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
        <circle cx="8.5" cy="7" r="2.5" />
        <circle cx="15.5" cy="17" r="2.5" />
      </svg>
    </button>
    {#if settings}
      <label>
        Mouse sensitivity <strong>{sensitivity.toFixed(2)}×</strong>
        <input
          aria-label="Sensitivity"
          type="range"
          min="0.25"
          max="3"
          step="0.05"
          bind:value={sensitivity}
        />
      </label>
    {:else if capture === "denied"}
      <p role="status">Mouse capture blocked. Click to retry.</p>
    {/if}
  {/if}
</footer>

<style>
  footer, button, span {
    display: flex;
    gap: 0.45rem;
    justify-content: center;
    align-items: center;
  }

  footer, label, p {
    position: absolute;
    bottom: var(--edge);
    box-sizing: border-box;
    padding: 0.45rem;
    border: 1px solid #ffffff35;
    border-radius: 2rem;
    box-shadow: 0 4px 24px #17263619;
    color: white;
    background: #12263de8;
    font-size: 0.86rem;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    backdrop-filter: blur(18px);
  }

  .count {
    margin: 0 0.6rem;
  }

  .count::before {
    content: "";
    width: 0.78rem;
    height: 0.78rem;
    border: 2px solid #fff4d8;
    border-radius: 50%;
    background: #ff752e;
  }

  button {
    height: 2.35rem;
    padding: 0 1rem;
    border: 0;
    border-radius: 2rem;
    color: inherit;
    background: #ffffff21;
    font: inherit;
    cursor: pointer;
  }

  button:hover, button[aria-expanded=true] {
    background: #ffffff38;
  }

  .control {
    color: #112d42;
    background: #7ef1d8;
  }

  .control:hover {
    background: #a4ffea;
  }

  .tune {
    width: 2.35rem;
    padding: 0;
  }

  svg {
    width: 1.15rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.9;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .play svg {
    fill: currentColor;
    stroke: none;
  }

  label, p {
    right: 0;
    bottom: calc(100% + 0.6rem);
    margin: 0;
    padding: 0.8rem 1rem;
    border-radius: 1rem;
  }

  label {
    display: grid;
    grid-template-columns: 1fr 4rem;
    gap: 0.4rem;
  }

  strong {
    color: #7ef1d8;
    text-align: right;
  }

  input {
    grid-column: 1 / -1;
    margin: 0;
    accent-color: #7ef1d8;
  }

  .active {
    gap: 1rem;
    padding: 0.7rem 1.2rem;
    pointer-events: none;
  }

  .stance {
    width: 4.25rem;
    stroke: #ffffff65;
    stroke-width: 1;
  }

  .mode {
    width: 3.8rem;
    height: 1.35rem;
    border-radius: 1rem;
    color: #d3e2ef;
    background: #ffffff19;
    font-size: 0.73rem;
  }

  .manual {
    color: #112d42;
    background: #7ef1d8;
  }

  kbd {
    padding: 0.16rem 0.4rem;
    border: 1px solid #ffffff4d;
    border-radius: 0.4rem;
    color: #7ef1d8;
    font: inherit;
  }

  @media (max-width: 53rem) {
    footer, .active {
      gap: 0.3rem;
      font-size: 0.76rem;
    }
    button {
      padding: 0 0.65rem;
    }
    button:not(.tune) svg, .count {
      display: none;
    }
    .active {
      gap: 0.65rem;
      padding: 0.6rem;
    }
    .active span {
      gap: 0.25rem;
    }
    kbd {
      padding: 0.16rem 0.25rem;
    }
  }

  @media (max-width: 38rem) {
    .stance {
      display: none;
    }
  }

  @media (max-width: 33rem) {
    .release {
      display: none;
    }
  }

  @media (max-width: 27rem) {
    .restart {
      display: none;
    }
  }

  @media (max-width: 22rem) {
    .mode {
      display: none;
    }
  }

  @media (max-width: 21rem) {
    button {
      padding: 0 0.45rem;
    }
    .active {
      font-size: 0.7rem;
    }
  }
</style>
