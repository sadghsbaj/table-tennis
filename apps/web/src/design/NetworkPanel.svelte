<script lang="ts">
  import Download from "@lucide/svelte/icons/download";
  import Wifi from "@lucide/svelte/icons/wifi";

  import { networkSnapshot, quality, type NetworkReport } from "../online/diagnostics";
  import type { DuelClient } from "../online/client";

  let { client, playing, finished, recording, fps, report }: {
    client: DuelClient;
    playing: boolean;
    finished: boolean;
    recording: boolean;
    fps: boolean;
    report?: NetworkReport;
  } = $props();

  let data = $state.raw<ReturnType<typeof networkSnapshot>>();
  const summary = $derived(!playing ? report?.export().summary : undefined);

  $effect(() => {
    const source = client;
    data = networkSnapshot(source);
    if (!playing)
      return;
    const timer = window.setInterval(() => data = networkSnapshot(source), 300);
    return () => clearInterval(timer);
  });

  function ms(value: number | null): string {
    return value === null ? "–" : value + " ms";
  }
</script>

{#if data}
  {let status = $derived(quality(data))}
  <aside
    class={["network glass", { live: playing, fps }]}
    aria-label="Network stats"
    aria-live="off"
  >
    <div class="top">
      <strong data-quality={playing ? status : undefined}>
        <Wifi size={17} /> {playing ? status : finished ? "Match network" : "Network"}
      </strong>
      {#if recording}<small>REC</small>{/if}
    </div>
    <dl>
      {#if playing}
        <dt>Ping</dt>
        <dd>{ms(data.pingMs)}</dd>
        <dt>Jitter</dt>
        <dd>{ms(data.jitterMs)}</dd>
        <dt>Opponent ping</dt>
        <dd>{ms(data.peerPingMs)}</dd>
        <dt>Pose delay</dt>
        <dd>{ms(data.poseDelayMs)}</dd>
      {:else}
        {#if summary?.probes}
          <dt>Median ping</dt>
          <dd>{ms(summary.medianMs)}</dd>
          <dt>95th percentile</dt>
          <dd>{ms(summary.p95Ms)}</dd>
        {:else}
          <dt>Recent p95</dt>
          <dd>{ms(data.p95Ms)}</dd>
        {/if}
        <dt>Longest gap</dt>
        <dd>{ms(data.maxGapMs)}</dd>
        <dt>Reconnects</dt>
        <dd>{data.reconnects}</dd>
      {/if}
      <dt>Ball corrections</dt>
      <dd>{data.corrections}</dd>
      <dt>Largest shift</dt>
      <dd>{data.maxCorrectionCm} cm</dd>
      <dt>Sync errors</dt>
      <dd>{data.mismatches}</dd>
    </dl>
    {#if report && !playing}
      <button data-cue="click" onclick={report.download.bind(report)}>
        <Download size={17} /> Download report
      </button>
    {/if}
  </aside>
{/if}

<style>
  .network {
    --layer: rgb(9 26 49 / 74%);
    position: absolute;
    top: calc(var(--vertical) + clamp(50px, 6.6vh, 68px) + 1em);
    right: var(--pad);
    z-index: 3;
    width: 15.6em;
    padding: 1.18em 1.28em;
    border-radius: 2em;
    corner-shape: squircle;
    font-size: clamp(14px, 1vw, 16px);
    font-variant-numeric: tabular-nums;
    animation: arrive .25s var(--ease);
  }

  .network.live {
    top: var(--vertical);
    pointer-events: none;
  }

  .network.live.fps {
    top: calc(var(--vertical) + 58px);
  }

  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .top strong {
    gap: .55em;
  }

  strong[data-quality=Stable] :global(svg) {
    color: #81efd1;
  }

  strong[data-quality=Variable] :global(svg) {
    color: #ffcd80;
  }

  strong:is([data-quality=Slow], [data-quality=Stalled], [data-quality=Offline]) :global(svg) {
    color: #ff9988;
  }

  small {
    display: flex;
    gap: .4em;
    align-items: center;
    font-size: .73em;
    font-weight: 600;
    letter-spacing: .05em;
  }

  small::before {
    content: "";
    width: .63em;
    height: .63em;
    border-radius: 50%;
    background: #ff806b;
  }

  dl {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: .44em;
    margin: .95em 0 0;
  }

  dt {
    color: #cadcf1;
    font-weight: 400;
  }

  dd {
    margin: 0;
    text-align: right;
  }

  .network button {
    width: 100%;
    margin-top: 1.05em;
    padding: .92em .4em;
    border-radius: 1.24em;
    background: #cadcf11c;
    font-size: 1em;
  }

  .network button:hover {
    background: #cadcf131;
  }

  @media (max-width: 740px) {
    .network:not(.live) {
      top: var(--vertical);
      right: auto;
      left: var(--pad);
      width: auto;
      padding: 0;
    }
    .network:not(.live) :is(.top, dl) {
      display: none;
    }
    .network button {
      margin: 0;
      padding-inline: 1em;
    }
  }

  @media (max-height: 700px) {
    .network {
      font-size: 13px;
    }
  }
</style>
