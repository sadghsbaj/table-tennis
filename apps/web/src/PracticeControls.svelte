<script lang="ts">
  import { CLASSIC, FOOTWORK, RALLY, type RallyControls } from "@table-tennis/game";
  import { onMount } from "svelte";

  import { bindControls, type Capture, type Controls } from "./input/controls";
  import type { Practice } from "./rendering/court/practice";

  let { canvas, practice, feed, playerX, playerZ, manual, facing, armed }: {
    canvas: HTMLCanvasElement;
    practice: Practice;
    feed: number;
    playerX: number;
    playerZ: number;
    manual: boolean;
    facing: number;
    armed: boolean;
  } = $props();
  let paused = $state(false);
  let capture = $state<Capture>("idle");
  let sensitivity = $state(1);
  let settings = $state(false);
  let classic = $state(false);
  let alternate = $state(false);
  let custom = $state.raw<RallyControls>({ ...RALLY });
  let profile = $derived(classic ? CLASSIC : custom);
  let holding = $state(false);
  const cx = $derived(37 + 30 * playerX / FOOTWORK.halfWidth);
  const cy = $derived(6 + 18 * (playerZ - FOOTWORK.near) / (FOOTWORK.far - FOOTWORK.near));
  const choices: [keyof RallyControls, string][] = [
    ["steadyCamera", "Steady camera"],
    ["manualTurn", "Manual turn · Q / E"],
    ["centred", "Centred start"],
    ["block", "Soft block"],
    ["spin", "Hold LMB for sidespin"],
  ];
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

  function compare(useClassic: boolean): void {
    classic = useClassic;
    practice.restart(useClassic ? CLASSIC : custom, alternate);
    if (paused)
      practice.setPaused(true);
  }

  function change(key: keyof RallyControls): void {
    custom = { ...custom, [key]: !custom[key] };
    compare(false);
  }

  function saveTrace(): void {
    const file = new Blob([practice.log.export()], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "practice.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function shortcut(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat)
      return;
    if (event.code === "Digit1" || event.code === "Digit2") {
      compare(event.code === "Digit1");
    } else if (event.code === "Space" && !settings) {
      event.preventDefault();
      toggle();
    } else if (event.code === "Escape")
      settings = false;
    else if (event.code === "KeyR")
      restart();
  }

  onMount(() => {
    controls = bindControls(
      canvas,
      {
        sensitivity: () => sensitivity,
        tick: (sample) => holding = sample.primary.held,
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

<div class="profiles" role="group" aria-label="Practice controls">
  <button aria-pressed={classic} aria-keyshortcuts="1" onclick={() => compare(true)}>
    <kbd>1</kbd>Classic
  </button>
  <button aria-pressed={!classic} aria-keyshortcuts="2" onclick={() => compare(false)}>
    <kbd>2</kbd>Rally
  </button>
</div>

<footer class={{ active: capture === "active" }}>
  <span class="count">Ball {String(feed).padStart(2, "0")}</span>
  {#if capture === "active"}
    <span>
      <kbd>WASD</kbd>Move
      <svg class="stance" viewBox="0 0 74 30" role="img" aria-label="Player position">
        <rect x="1" y="1" width="72" height="28" rx="6" fill="#ffffff0d" />
        <path d="M37 1v28M1 15h72" stroke-dasharray="2 3" />
        <circle {cx} {cy} r="3.6" fill="#7ef1d8" stroke="none" />
        <path
          d="M{cx} {cy}l{-Math.sin(facing * 3) * 9} {-Math.cos(facing * 3) * 9}"
          stroke="#fff"
          stroke-width="2"
        />
      </svg>
    </span>
    {#if profile.manualTurn}
      <span class="turn"
        ><kbd>Q/E</kbd>{facing > 0.02 ? "Left" : facing < -0.02 ? "Right" : "Turn"}</span
      >
    {/if}
    {#if profile.spin}
      <span class={{ spin: true, holding }}><kbd>LMB</kbd>{armed ? "Brush" : "Spin"}</span>
    {/if}
    <span>
      <kbd>RMB</kbd>Flip <span class={{ mode: true, manual }}>{manual ? "Manual" : "Auto"}</span>
    </span>
    <span class="pause"><kbd>Space</kbd>{paused ? "Resume" : "Pause"}</span>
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
      title="Practice settings"
      aria-label="Practice settings"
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
      <section aria-label="Practice settings">
        <div class="line">
          <b>Practice</b><button
            class="close"
            aria-label="Close settings"
            onclick={() => settings = false}
          >
            ×
          </button>
        </div>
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
        <div class="line">
          Feed
          <button
            class="feed"
            onclick={() => {
              alternate = !alternate;
              compare(classic);
            }}
          >
            {alternate ? "Alternate" : "Centre"} <span aria-hidden="true">⇄</span>
          </button>
        </div>
        <div class="line">
          <b>Rally controls</b>
          <button
            class="reset"
            onclick={() => {
              custom = { ...RALLY };
              compare(false);
            }}
          >
            Reset
          </button>
        </div>
        {#each choices as [key, name] (key)}
          <label class="line">
            {name} <input type="checkbox" checked={custom[key]} onchange={() => change(key)} />
          </label>
        {/each}
        <small>Changing a control restarts in Rally.</small>
        <button class="trace" onclick={saveTrace}>Save last 10 attempts · JSON</button>
      </section>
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

  footer, section, p, .profiles {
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

  .control, .profiles button[aria-pressed=true] {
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

  section, p {
    right: 0;
    bottom: calc(100% + 0.6rem);
    margin: 0;
    padding: 0.8rem 1rem;
    border-radius: 1rem;
  }

  section {
    width: min(18.5rem, calc(100vw - 1.5rem));
    max-height: calc(100dvh - 7rem);
    overflow: auto;
    text-align: left;
  }

  .line {
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: 2rem;
  }

  .line:has(b) {
    margin-bottom: 0.3rem;
    padding-bottom: 0.35rem;
    border-bottom: 1px solid #ffffff24;
  }

  .line:has(.feed) {
    margin: 0.7rem 0;
  }

  section button {
    height: 1.75rem;
    padding: 0 0.65rem;
    font-size: 0.8rem;
  }

  .close {
    width: 1.75rem;
    padding: 0;
    font-size: 1.25rem;
  }

  .trace {
    width: 100%;
    height: 2rem;
    margin-top: 0.7rem;
  }

  small {
    color: #b6cada;
  }

  label:not(.line) {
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

  input[type=checkbox] {
    width: 1.05rem;
    height: 1.05rem;
    cursor: pointer;
  }

  .profiles {
    top: 2.15rem;
    bottom: auto;
    display: flex;
    gap: 0.15rem;
    padding: 0.27rem;
  }

  .profiles button {
    height: 2rem;
    padding: 0 0.85rem;
    background: transparent;
  }

  .profiles button:hover {
    background: #ffffff21;
  }

  .profiles kbd {
    border-color: currentColor;
    color: inherit;
    font-size: 0.72rem;
  }

  .holding kbd {
    color: #112d42;
    background: #7ef1d8;
  }

  .active {
    gap: 1rem;
    padding: 0.7rem 1.2rem;
    pointer-events: none;
  }

  .stance {
    width: 4.25rem;
    overflow: visible;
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

  @media (max-width: 65rem) {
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

  @media (max-width: 48rem) and (min-height: 32rem) {
    .profiles {
      top: auto;
      bottom: calc(var(--edge) + 4rem);
    }
    .profiles:has(+ footer section) {
      display: none;
    }
  }

  @media (max-width: 48rem) {
    .stance, .release, .restart {
      display: none;
    }
  }

  @media (max-width: 36rem) {
    .mode, .pause {
      display: none;
    }
  }

  @media (max-width: 27rem) {
    .active span:has(.mode) {
      display: none;
    }
  }

  @media (max-width: 28rem) and (max-height: 32rem) {
    .profiles {
      left: 4.3rem;
    }

    .profiles button {
      padding: 0 0.5rem;
      font-size: 0.75rem;
    }

    .profiles kbd {
      display: none;
    }
  }

  @media (max-width: 35rem) {
    section {
      right: 50%;
      transform: translateX(50%);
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
