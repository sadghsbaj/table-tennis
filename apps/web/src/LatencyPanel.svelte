<script lang="ts">
  import { DEFAULT_LINK, LatencyRally, type LinkSettings } from "@table-tennis/game";
  import { onMount } from "svelte";

  import type { Practice } from "./rendering/court/practice";

  let { practice, restart, playing, hidden }: {
    practice: Practice;
    restart: () => void;
    playing: boolean;
    hidden: boolean;
  } = $props();

  let options = $state({ ...DEFAULT_LINK });
  let link = new LatencyRally(DEFAULT_LINK);
  let stats = $state.raw(link.stats);
  const modes: LinkSettings["playback"][] = ["Raw", "Smooth", "Hybrid"];
  const description = {
    Raw: "Show late opponent hits as soon as they arrive.",
    Smooth: "Buffer the far end of the flight and catch up as the ball returns.",
    Hybrid: "Preview the received swing and adapt the buffer to the connection.",
  };
  const pings = [0, 20, 40, 80, 120, 200];
  const choices: {
    key: "jitter" | "loss" | "outage";
    label: string;
    values: number[];
    unit: string;
  }[] = [
    { key: "jitter", label: "Jitter", values: [0, 10, 30], unit: " ms" },
    { key: "loss", label: "Loss", values: [0, 2, 5], unit: "%" },
    { key: "outage", label: "Outage", values: [0, 75, 150], unit: " ms" },
  ];

  function select(change: Partial<LinkSettings>): void {
    options = { ...options, ...change };
    restart();
  }

  function shortcut(event: KeyboardEvent): void {
    if (!playing || event.repeat || event.ctrlKey || event.metaKey || event.altKey)
      return;
    const ping = pings[Number(event.key) - 1];
    if (ping !== undefined)
      select({ ping });
    if (event.code === "KeyG")
      select({ playback: modes[modes.indexOf(options.playback) + 1] ?? "Raw" });
  }

  onMount(() => {
    practice.setLink(() => {
      link = new LatencyRally(options);
      stats = link.stats;
      return link;
    });
    const timer = window.setInterval(
      () => {
        if (playing)
          stats = link.stats;
      },
      33,
    );
    return () => clearInterval(timer);
  });
</script>

<svelte:window onkeydown={shortcut} />

{#if !hidden}
  <aside class={{ playing }} aria-label="Latency simulation">
    {#if !playing}
      <h2>Simulated ping <small>RTT · ms</small></h2>
      <div class="group" role="group" aria-label="Ping">
        {#each pings as ping, index (ping)}
          <button
            aria-pressed={ping === options.ping}
            aria-keyshortcuts={String(index + 1)}
            onclick={() => select({ ping })}
          >
            {ping}
          </button>
        {/each}
      </div>
      {#each choices as item (item.key)}
        <div class="row">
          {item.label}
          <div class="group" role="group" aria-label={item.label}>
            {#each item.values as value (value)}
              <button
                aria-pressed={options[item.key] === value}
                onclick={() => select({ [item.key]: value })}
              >
                {value}{item.unit}
              </button>
            {/each}
          </div>
        </div>
      {/each}
      <div class="row">
        Ball
        <div class="group" role="group" aria-label="Ball playback">
          {#each modes as playback (playback)}
            <button
              aria-pressed={options.playback === playback}
              onclick={() => select({ playback })}
            >
              {playback}
            </button>
          {/each}
        </div>
      </div>
      <p>{description[options.playback]} {options.outage ? "Outages repeat every 3 s." : ""}</p>
      <p>Changes restart the rally. Use 1–6 for ping and G to switch playback.</p>
    {:else}
      <h2>{options.ping} ms · {options.playback} <small>Simulated</small></h2>
    {/if}
    {#if playing || stats.localFeet}
      <div class="readout">
        <div>Received <strong>{stats.age} ms ago</strong></div>
        <div>Bot hits <strong>{stats.returns}</strong></div>
        <div>Corrections <strong>{stats.corrections} · {stats.peak} cm max</strong></div>
        <div>Ball buffer <strong>{stats.buffer} ms</strong></div>
        {#if options.playback === "Hybrid"}
          <div>Predicted hits <strong>{stats.anticipated}</strong></div>
        {/if}
        {#if options.loss || options.outage}
          <div>Lost packets <strong>{stats.lost}</strong></div>
        {/if}
      </div>
      <svg viewBox="-178 0 356 88" aria-label="Movement from above" role="img">
        <path d="M-89 16H89V3H-89Z" fill="#ffffff15" stroke="#ffffff85" />
        <path d="M0 3v80" stroke="#ffffff38" stroke-dasharray="4" />
        {#each [
          { feet: stats.feet, blade: stats.blade, color: "#ffb36b" },
          { feet: stats.localFeet, blade: stats.localBlade, color: "#80f5dd" },
        ] as {feet, blade, color} (color)}
          {#if feet && blade}
            <g stroke={color} fill={color}>
              <line
                x1={116 * feet.x}
                y1={16 + (feet.z - 1.37) * 62}
                x2={116 * blade.x}
                y2={16 + (blade.z - 1.37) * 62}
                stroke-width="2"
              />
              <rect
                x={116 * feet.x - 15}
                y={11 + (feet.z - 1.37) * 62}
                width="30"
                height="10"
                rx="5"
              />
              <circle cx={116 * blade.x} cy={16 + (blade.z - 1.37) * 62} r="7" />
            </g>
          {/if}
        {/each}
      </svg>
      <div class="legend"><span>You</span><span>At opponent</span></div>
    {/if}
  </aside>
{/if}

<style>
  aside {
    position: absolute;
    top: 5.55rem;
    right: var(--edge);
    box-sizing: border-box;
    width: min(18rem, 100vw - 2 * var(--edge));
    max-height: calc(100dvh - 11rem);
    padding: 1.1rem;
    overflow: auto;
    border: 1px solid #ffffff24;
    border-radius: 1.6rem;
    corner-shape: superellipse(1.5);
    box-shadow: 0 8px 26px #16253828;
    color: #f5faff;
    background: #102640ea;
    font-size: .83rem;
    font-weight: 550;
    font-variant-numeric: tabular-nums;
    backdrop-filter: blur(15px);
  }

  aside.playing {
    top: 2.45rem;
    width: 14rem;
    max-height: calc(100dvh - 8rem);
    padding: .85rem 1rem;
    pointer-events: none;
  }

  h2, .row, .legend, .readout div {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  h2 {
    margin: 0 0 .7rem;
    font-size: 1rem;
  }

  .playing h2 {
    font-size: .88rem;
  }

  small, p, .readout {
    color: #c4d2e3;
    font-size: .75rem;
  }

  .row {
    margin-top: .55rem;
  }

  .group {
    display: flex;
    gap: .1rem;
    padding: .19rem;
    border-radius: .85rem;
    background: #091b3073;
  }

  .row .group {
    width: 11.35rem;
  }

  button {
    flex: 1;
    padding: .46rem 0;
    border: none;
    border-radius: .67rem;
    color: inherit;
    background: none;
    font: inherit;
    font-size: .8rem;
  }

  button:hover {
    background: #ffffff19;
  }

  button[aria-pressed=true] {
    color: #102640;
    background-color: #f4f9ff;
  }

  p {
    line-height: 1.5;
  }

  .readout {
    padding-top: .5rem;
    border-top: 1px solid #ffffff24;
    line-height: 1.7;
  }

  strong {
    color: white;
    font-weight: 600;
  }

  svg {
    display: block;
    width: 100%;
    margin: .55rem 0 .2rem;
  }

  .legend {
    gap: 1rem;
    justify-content: center;
    color: #80f5dd;
    font-size: .72rem;
  }

  .legend span + span {
    color: #ffb36b;
  }

  .legend span::before {
    content: "●";
    margin-right: .25rem;
  }
</style>
