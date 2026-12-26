<script lang="ts">
  import {
    feedLane,
    FOOTWORK,
    opposite,
    type Difficulty,
    type FeedPattern,
    type Match,
    type MatchOptions,
    type ServeMode,
  } from "@table-tennis/game";
  import { onMount } from "svelte";

  import { ContactSounds } from "./audio/contacts";
  import { readPreferences } from "./design/session";
  import DuelPanel from "./DuelPanel.svelte";
  import { bindControls, type Capture, type Controls } from "./input/controls";
  import LatencyPanel from "./LatencyPanel.svelte";
  import MatchHud from "./MatchHud.svelte";
  import type { Practice } from "./rendering/court/practice";

  let {
    canvas,
    practice,
    latency,
    rally,
    serve,
    score,
    cue,
    result,
    feed,
    playerX,
    playerZ,
    manual,
  }: {
    canvas: HTMLCanvasElement;
    latency: boolean;
    practice: Practice;
    rally: boolean;
    serve: boolean;
    score: Match | undefined;
    cue: string;
    result: string;
    feed: number;
    playerX: number;
    playerZ: number;
    manual: boolean;
  } = $props();
  let paused = $state(false);
  let started = $state(false);
  let capture = $state<Capture>("idle");
  const sounds = new ContactSounds();
  let muted = $state(readSetting("mute") === "true");
  const savedSensitivity = Number(readSetting("sensitivity"));
  let sensitivity = $state(
    savedSensitivity >= 0.25 && savedSensitivity <= 3 ? savedSensitivity : 1,
  );
  let settings = $state(false);
  let block = $state(true);
  let serveMode = $state<ServeMode>("alternate");
  let alternate = $state(false);
  const levels: Difficulty[] = ["Easy", "Medium", "Hard"];
  let level = $state<Difficulty>("Medium");

  function selectLevel(next: Difficulty): void {
    if (!practice.team || level === next)
      return;
    level = next;
    practice.team.difficulty = next;
    restart();
  }
  const patterns: FeedPattern[] = ["Left", "Middle", "Right", "Mix"];
  let pattern = $state<FeedPattern>("Mix");

  function selectFeed(next: FeedPattern): void {
    if (!practice.doubles || settings || pattern === next)
      return;
    pattern = next;
    practice.doubles.pattern = next;
    restart();
  }
  const cx = $derived(37 + 30 * playerX / FOOTWORK.halfWidth);
  const cy = $derived(6 + 18 * (playerZ - FOOTWORK.near) / (FOOTWORK.far - FOOTWORK.near));
  let controls: Controls;

  $effect(() => {
    if (score?.winner && capture === "active")
      controls.reset();
  });

  function configure(options: MatchOptions): void {
    practice.restart({ block }, false, undefined, options);
    practice.setPaused(true);
    started = false;
  }

  function activate(): void {
    if (controls.active)
      return;
    if (score?.winner) {
      if (practice.duel?.network) {
        restart();
        score = undefined;
      } else
        configure({ difficulty: score.difficulty, first: opposite(score.first) });
    }
    settings = false;
    if (!muted)
      void sounds.start();
    if (document.activeElement instanceof HTMLButtonElement)
      document.activeElement.blur();
    controls.activate();
  }

  function readSetting(key: string): string | null {
    try {
      return window.localStorage.getItem("practice." + key);
    } catch {
      return null;
    }
  }

  function remember(key: string, value: boolean | number): void {
    try {
      window.localStorage.setItem("practice." + key, String(value));
    } catch {
      // Keep playing with the current setting when storage is disabled.
    }
  }

  function toggleSound(): void {
    muted = !muted;
    if (!muted && capture === "active")
      void sounds.start();
    sounds.setMuted(muted);
    remember("mute", muted);
  }

  function syncDuel(match: Match): void {
    score = match;
  }

  function toggle(): void {
    if (score)
      return controls.reset();
    paused = !paused;
    practice.setPaused(paused);
  }

  function restart(): void {
    paused = false;
    practice.restart();
    if (practice.duel)
      practice.setAutomatic(readPreferences().automatic);
    if (rally && capture !== "active") {
      started = false;
      practice.setPaused(true);
    }
  }

  function updateDrill(): void {
    practice.restart({ block }, alternate, serve ? serveMode : undefined);
    if (practice.duel)
      practice.setAutomatic(readPreferences().automatic);
    if (paused || rally)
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

  function togglePlay(): void {
    if (rally && capture !== "active")
      activate();
    else
      toggle();
  }

  function shortcut(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat)
      return;
    const choice = patterns[Number(event.key) - 1];
    if (choice) {
      selectFeed(choice);
      return;
    }
    if (event.code === "Space" && !settings && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      togglePlay();
    } else if (event.code === "Escape")
      settings = false;
    else if (event.code === "KeyM")
      toggleSound();
    else if (event.code === "KeyL")
      practice.duel?.network?.interrupt();
    else if (event.code === "KeyR" && (!score || !controls.active))
      restart();
  }

  function setCapture(state: Capture): void {
    capture = state;
    if (!rally)
      return;
    if (state === "active") {
      started = true;
      paused = false;
    }
    practice.setPaused(state !== "active");
  }

  onMount(() => {
    if (practice.duel) {
      const preferences = readPreferences();
      sensitivity = preferences.sensitivity;
      practice.setAutomatic(preferences.automatic);
    }
    practice.setStepListener((step) => {
      if (!muted && capture === "active")
        sounds.footfall(step);
    });
    practice.setImpactListener((event, x) => {
      if (!muted && capture === "active")
        sounds.play(event, x);
    });
    if (rally)
      practice.setPaused(true);
    controls = bindControls(
      canvas,
      {
        sensitivity: () => sensitivity,
        status: setCapture,
      },
    );
    practice.setInput(controls);
    canvas.addEventListener("click", activate);
    return () => {
      canvas.removeEventListener("click", activate);
      practice.setInput(undefined);
      practice.setStepListener(undefined);
      practice.setImpactListener(undefined);
      sounds.dispose();
      controls.dispose();
      practice.duel?.network?.dispose();
    };
  });
</script>

<svelte:window onkeydown={shortcut} />

{#snippet speaker()}
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 9h4l5-4v14l-5-4H3z" />
    {#if muted}
      <path d="m16 10 5 5m0-5-5 5" />
    {:else}
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12" />
    {/if}
  </svg>
{/snippet}

{#if latency}
  <LatencyPanel {practice} {restart} playing={capture === "active"} hidden={settings} />
{/if}
{#if practice.team && capture !== "active" && !settings}
  <div class="lanes" role="group" aria-label="Bot difficulty">
    {#each levels as option (option)}
      <button onclick={() => selectLevel(option)} aria-pressed={option === level}>{option}</button>
    {/each}
  </div>
{/if}
{#if practice.doubles && capture !== "active" && !settings}
  <div class="lanes" role="group" aria-label="Feed pattern">
    {#each patterns as option, i (option)}
      <button onclick={() => selectFeed(option)} aria-pressed={pattern === option}>
        <kbd>{i + 1}</kbd>{option}
      </button>
    {/each}
  </div>
{/if}
{#if practice.duel}
  <DuelPanel
    drill={practice.duel}
    {restart}
    playing={capture === "active"}
    hidden={settings}
    onscore={syncDuel}
  />
{:else if score && !settings}
  <MatchHud {score} {started} {result} {cue} {configure} active={capture === "active"} />
{/if}
<footer class={{ active: capture === "active" }}>
  {#if practice.doubles && capture === "active"}
    <span class="count">{feedLane(pattern, feed)}</span>
  {:else if !rally}
    <span class="count">Ball {String(feed).padStart(2, "0")}</span>
  {/if}
  {#if capture === "active"}
    <span class="move">
      <kbd>WASD</kbd>
      <svg class="stance" viewBox="-6 -4 86 38" role="img" aria-label="Player position">
        <rect x="-5" y="-3" width="84" height="36" rx="6" fill="#ffffff0d" />
        <path d="M37 -3v36M-5 15h84" stroke-dasharray="2 3" />
        <g class="body" stroke="#12263d">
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
    <span class="flip">
      <kbd>RMB</kbd>Flip <span class={{ mode: true, manual }}>{manual ? "Manual" : "Auto"}</span>
    </span>
    <span class="pause"
      ><kbd class={{ chosen: paused }}>Space</kbd>{paused ? "Resume" : "Pause"}</span
    >
    {#if paused}
      <span class="restart"><kbd>R</kbd>Restart</span>
    {/if}
    <span class="audio" aria-label={muted ? "Sound off" : "Sound on"}
      ><kbd>M</kbd>{@render speaker()}</span
    >
    <span class="release"><kbd>Esc</kbd>Menu</span>
  {:else}
    <button class="control" disabled={capture === "pending"} onclick={activate}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="2" width="14" height="20" rx="7" />
        <path d="M12 6v4" />
      </svg>
      {capture === "pending"
        ? "Connecting…"
        : capture === "denied"
          ? "Retry mouse"
          : score
            ? score.winner ? "Rematch" : started ? "Resume match" : "Start match"
            : serve
              ? started ? "Resume practice" : "Practice serves"
              : practice.doubles || practice.team
                ? started ? "Resume doubles" : "Play doubles"
                : rally ? started ? "Resume rally" : "Play rally" : "Control paddle"}
    </button>
    {#if !rally}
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
    {/if}
    {#if !score || started}
      <button
        class="reset"
        aria-label="Restart"
        aria-keyshortcuts="r"
        title="Restart (R)"
        onclick={restart}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 10a9 9 0 1 1 2 8M3 4v6h6" />
        </svg>
        <span>{score ? "New match" : "Restart"}</span>
      </button>
    {/if}
    <button
      class="sound"
      aria-label="Court sounds"
      title={muted ? "Enable sound (M)" : "Mute (M)"}
      aria-keyshortcuts="m"
      aria-pressed={!muted}
      onclick={toggleSound}
    >
      {@render speaker()}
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
            onchange={() => {
              if (!practice.duel)
                remember("sensitivity", sensitivity);
            }}
          />
        </label>
        {#if serve}
          <div class="line">
            Server
            <button
              class="feed"
              aria-label="Change server"
              onclick={() => {
                serveMode = serveMode === "alternate"
                  ? "player"
                  : serveMode === "player" ? "bot" : "alternate";
                updateDrill();
              }}
            >
              {serveMode === "alternate" ? "Two each" : serveMode === "player" ? "You" : "Bot"}
              <span aria-hidden="true">⇄</span>
            </button>
          </div>
        {:else if !rally}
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
        {/if}
        <label class="line">
          Soft block
          <input
            aria-label="Soft block"
            type="checkbox"
            disabled={!!score && started}
            checked={block}
            onchange={() => {
              block = !block;
              updateDrill();
            }}
          />
        </label>
        <div class="tips">
          {#if serve}
            <b>Serve</b> Click to toss, then swipe forward. A longer push adds pace. Swipe
            diagonally for sidespin. A let repeats the serve.
          {/if}
          {#if block}
            <b>Short angle</b> Line up the block early. Just before contact, brush sideways with
            almost no forward push.
          {/if}
          <b>Power</b> Draw back a little, then flick forward through contact for topspin. Too much
          speed can send the ball long. <b>Sidespin</b> Push diagonally. A faster sideways stroke
          adds more spin. <b>Shortcuts</b> Space pauses the ball. R restarts practice. Esc releases
          the mouse.
        </div>
        {#if !practice.duel}
          <button class="trace" onclick={saveTrace}>Save last 10 attempts · JSON</button>
        {/if}
      </section>
    {:else if capture === "denied"}
      <p role="status">Mouse capture blocked. Click to retry.</p>
    {:else if rally && !started && !latency}
      <p class="guide">
        {#if practice.team}
          You start left. Blue is your partner. Either of you can take the next ball.
        {:else if practice.doubles}
          You start left. Blue covers open space. Cross the middle to swap sides.
        {:else if practice.duel}
          Blue uses mouse inputs too. Click to toss on your serve, then swipe forward.
        {:else if score}
          Click to toss, then swipe forward. The orange dot marks the server.
        {:else if serve}
          {serveMode === "bot"
            ? "Watch the toss and line up your return."
            : "Click to toss, then swipe forward. Aim diagonally for spin."}
        {:else}
          {block ? "Hold steady to block. Brush sideways for a short angle. " : ""}Flick forward for
          power. Push diagonally for spin.
        {/if}
      </p>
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

  footer, section, p {
    position: absolute;
    bottom: var(--edge);
    z-index: 1;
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

  .lanes {
    position: absolute;
    top: 8rem;
    left: var(--edge);
    display: flex;
    gap: 0.18rem;
    padding: 0.28rem;
    border-radius: 2rem;
    color: white;
    background: #12263de8;
    font-size: 0.86rem;
    font-weight: 650;
    backdrop-filter: blur(18px);
  }

  .lanes[aria-label="Bot difficulty"] {
    top: 9.1rem;
  }

  .lanes button {
    gap: 0.45rem;
    padding: 0 0.82rem;
    background: transparent;
  }

  .lanes button:hover {
    background: #ffffff21;
  }

  .lanes button[aria-pressed=true] {
    color: #112d42;
    background: #7ef1d8;
  }

  .lanes button[aria-pressed=true] kbd {
    border-color: #112d4266;
    color: inherit;
  }

  @media (max-width: 46rem) {
    .lanes kbd {
      display: none;
    }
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

  .sound, .tune {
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

  .guide {
    right: 50%;
    width: max-content;
    max-width: calc(100vw - 2rem);
    padding: 0.6rem 1rem;
    color: #e7f2ef;
    font-size: 0.8rem;
    font-weight: 550;
    text-align: center;
    white-space: normal;
    transform: translateX(50%);
  }

  section {
    width: min(18.5rem, calc(100vw - 1.5rem));
    max-height: calc(100dvh - 7rem);
    overflow: auto;
    scrollbar-width: thin;
    scrollbar-color: #7ef1d880 transparent;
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

  .chosen {
    color: #112d42;
    background: #7ef1d8;
  }

  .active {
    bottom: min(var(--edge), 1.5dvh);
    gap: 0.9rem;
    padding: 0.35rem 1rem;
    font-size: 0.8rem;
    pointer-events: none;
  }

  .pause {
    padding-left: 0.9rem;
    border-left: 1px solid #ffffff40;
  }

  .stance {
    width: 4.65rem;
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
    button:not(.tune, .sound) svg, .count {
      display: none;
    }
    .active {
      gap: 0.65rem;
      padding: 0.35rem 0.6rem;
    }
    .active span {
      gap: 0.25rem;
    }
    kbd {
      padding: 0.16rem 0.25rem;
    }
  }

  @media (max-width: 60rem) {
    .pause {
      padding-left: 0.5rem;
    }
    .restart {
      display: none;
    }
  }

  @media (max-width: 44rem) {
    .stance, .release {
      display: none;
    }
  }

  @media (max-width: 36rem) {
    .mode, .move {
      display: none;
    }
  }

  @media (max-width: 27rem) {
    button.reset span {
      display: none;
    }
    button.reset svg {
      display: block;
    }
    button.reset {
      width: 2.35rem;
      padding: 0;
    }
    .flip {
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
