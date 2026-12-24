<script lang="ts">
  import { FOOTWORK } from "@table-tennis/game";
  import { onMount } from "svelte";

  import { bindControls, type Capture, type Controls } from "./input/controls";
  import type { PracticeView } from "./rendering/viewer";

  let { canvas, practice, feed, playerX, playerZ, manual, facing, swipe }: {
    canvas: HTMLCanvasElement;
    practice: PracticeView;
    feed: number;
    playerX: number;
    playerZ: number;
    manual: boolean;
    facing: number;
    swipe: number | null;
  } = $props();
  let paused = $state(false);
  let capture = $state<Capture>("idle");
  let sensitivity = $state(1);
  let settings = $state(false);
  let block = $state(true);
  let depth = $state(true);
  let alternate = $state(false);
  let holding = $state(false);
  const cx = $derived(37 + 30 * playerX / FOOTWORK.halfWidth);
  const cy = $derived(6 + 18 * (playerZ - FOOTWORK.near) / (FOOTWORK.far - FOOTWORK.near));
  const left = $derived(facing > 0.02);
  const right = $derived(facing < -0.02);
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

  function updateDrill(): void {
    practice.restart({ block }, alternate);
    if (paused)
      practice.setPaused(true);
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
    if (event.code === "Space" && !settings) {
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

{#if capture === "active" && holding && !paused && swipe !== null}
  <div class="brush">
    <strong
      >{Math.abs(swipe) < 0.05
        ? "Swipe left or right"
        : swipe > 0 ? "Swipe → · curves left" : "Swipe ← · curves right"}</strong
    >
    <div class="meter">
      <i
        style:left={50 + 50 * Math.min(0, swipe) + "%"}
        style:width={50 * Math.abs(swipe) + "%"}
      ></i>
    </div>
    Hold through contact
  </div>
{/if}

<footer class={{ active: capture === "active" }}>
  <span class="count">Ball {String(feed).padStart(2, "0")}</span>
  {#if capture === "active"}
    <span>
      <kbd>WASD</kbd>Move
      <svg
        class="stance"
        viewBox="-6 -4 86 38"
        role="img"
        aria-label="Player position and shoulders"
      >
        <rect x="-5" y="-3" width="84" height="36" rx="6" fill="#ffffff0d" />
        <path d="M37 -3v36M-5 15h84" stroke-dasharray="2 3" />
        <g class="body" transform="rotate({-facing * 180 / Math.PI} {cx} {cy})" stroke="#12263d">
          <path
            transform="translate({cx} {cy})"
            d="M-10 2Q-10 -2 -6 -2H6Q10 -2 10 2Q10 5 7 5H-7Q-10 5 -10 2Z"
            fill="#7ef1d8"
          />
          <circle {cx} {cy} r="4.3" fill="#fff4d8" />
          <path d="M{cx} {cy}m-3 -5 3 -3 3 3" fill="#ff803d" stroke="none" />
        </g>
      </svg>
    </span>
    <span class="turn">
      <kbd class={{ chosen: left }}>Q</kbd>
      <span>{left ? "↖ Left" : right ? "Right ↗" : "Stance"}</span>
      <kbd class={{ chosen: right }}>E</kbd>
    </span>
    <span class={{ spin: true, holding }}>
      <kbd>LMB</kbd> {holding ? swipe === null ? "Line up" : "Swipe ↔" : "Hold · Spin ↔"}
    </span>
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
              updateDrill();
            }}
          >
            {alternate ? "Alternate" : "Centre"} <span aria-hidden="true">⇄</span>
          </button>
        </div>
        <label class="line">
          Soft block
          <input
            aria-label="Soft block"
            type="checkbox"
            checked={block}
            onchange={() => {
              block = !block;
              updateDrill();
            }}
          />
        </label>
        <label class="line">
          Depth guide
          <input
            aria-label="Depth guide"
            type="checkbox"
            checked={depth}
            onchange={() => {
              depth = !depth;
              practice.setDepthGuide(depth);
            }}
          />
        </label>
        <div class="tips">
          <b>Depth</b> The ring tracks the ball. The mint brackets mark your paddle. <b>Stance</b>
          Tap Q or E to turn your shoulders and reach further on that side. Tap the opposite key to
          square up. Aim with the mouse. <b>Sidespin</b> Hold left mouse as the ball approaches.
          Swipe sideways once and hold through contact.
        </div>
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

  footer, section, p, .brush {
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

  .tips {
    margin-top: 0.5rem;
    color: #cfdfec;
    font-size: 0.8rem;
    font-weight: 500;
    line-height: 1.45;
    white-space: normal;
  }

  .tips b {
    display: block;
    margin-top: 0.5rem;
    color: #7ef1d8;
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

  .brush {
    top: 0.9rem;
    bottom: auto;
    width: 14rem;
    padding: 0.55rem 1rem;
    border-radius: 1rem;
    font-size: 0.77rem;
    text-align: center;
    pointer-events: none;
  }

  .meter {
    position: relative;
    height: 0.32rem;
    margin: 0.4rem 0;
    border-radius: 1rem;
    background: #ffffff33;
  }

  .meter::after {
    content: "";
    position: absolute;
    top: -0.14rem;
    left: 50%;
    width: 2px;
    height: 0.6rem;
    background: #fff;
  }

  .meter i {
    position: absolute;
    inset-block: 0;
    border-radius: 1rem;
    background: #7ef1d8;
  }

  @media (max-width: 51rem) {
    .brush {
      top: auto;
      bottom: calc(var(--edge) + 3.3rem);
      padding: 0.4rem 0.85rem;
    }
  }

  @media (max-height: 32rem) {
    .brush {
      top: 0.25rem;
      bottom: auto;
      padding: 0.28rem 0.65rem;
      font-size: 0;
    }
    .brush strong {
      font-size: 0.7rem;
    }
    .meter {
      height: 0.2rem;
      margin: 0.2rem 0 0;
    }
  }

  .turn span {
    min-width: 3.4rem;
  }

  .spin {
    min-width: 7.3rem;
  }

  .holding kbd, .chosen {
    color: #112d42;
    background: #7ef1d8;
  }

  .active {
    gap: 1rem;
    padding: 0.7rem 1.2rem;
    pointer-events: none;
  }

  .stance {
    width: 5.5rem;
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

  @media (max-width: 74rem) {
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

  @media (max-width: 55rem) {
    .release, .restart {
      display: none;
    }
  }

  @media (max-width: 44rem) {
    .turn span, .spin {
      min-width: 0;
    }
    .stance {
      display: none;
    }
  }

  @media (max-width: 36rem) {
    .mode, .pause {
      display: none;
    }
  }

  @media (max-width: 27rem) {
    .active span:has(.mode), .active span:has(.stance) {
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
