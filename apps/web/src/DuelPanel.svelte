<script lang="ts">
  import { DUEL_PROFILES, type DuelProfile, type Match } from "@table-tennis/game";
  import { onMount } from "svelte";

  import type { DuelDrill } from "./rendering/court/duel";

  let { drill, playing, hidden, restart, onscore }: {
    drill: DuelDrill;
    playing: boolean;
    hidden: boolean;
    restart: () => void;
    onscore: (match: Match) => void;
  } = $props();

  const profiles: DuelProfile[] = ["Direct", "Mixed", "Stress"];

  function snapshot(): {
    profile: DuelProfile;
    lag: number;
    peak: number;
    mismatches: number;
    ticks: number;
    blue: typeof drill.probe.blue;
    match: Match;
    status: string;
  } {
    const { live, profile, lag, peak, replay, mismatches } = drill.probe;
    const { match, service, outcome } = live;
    const serve = service.seat === "home:1";
    const ready = service.phase === "ready";
    const cue = serve ? ready ? "Click to toss" : "Swipe forward" : "Blue serves";
    const stage = ready || service.phase === "toss" && !service.forward;
    const winner = match.winner === "player" ? "You win" : "Blue wins";
    return {
      profile,
      lag,
      peak,
      mismatches,
      ticks: replay.tick,
      blue: { ...drill.probe.blue },
      match,
      status: match.winner ? winner : outcome || (stage ? cue : "Live"),
    };
  }

  let stats = $state.raw(snapshot());
  const link = $derived(DUEL_PROFILES[stats.profile]);
  const blue = $derived(stats.blue);
  const attempts = $derived(blue.landed + blue.out + blue.short + blue.missed);

  function refresh(): void {
    stats = snapshot();
    onscore(stats.match);
  }

  function change(profile: DuelProfile): void {
    if (drill.profile === profile)
      return;
    drill.profile = profile;
    restart();
    refresh();
  }

  onMount(() => {
    refresh();
    const timer = window.setInterval(refresh, 80);
    return () => clearInterval(timer);
  });
</script>

{#if !hidden}
  <aside class={{ playing }} aria-label="Input replay">
    <h2>You {stats.match.player} – {stats.match.bot} Blue <span>{stats.status}</span></h2>
    {#if !playing}
      <p>
        Play locally. A second simulation checks the same inputs from both paddles after a delay.
      </p>
      <div role="group" aria-label="Replay profile">
        {#each profiles as profile (profile)}
          <button aria-pressed={stats.profile === profile} onclick={() => change(profile)}>
            {profile}
          </button>
        {/each}
      </div>
      <p>
        Simulated one-way delays · {link.home} / {link.away} ms<br /> Jitter ±{link.jitter} ms ·
        Stalls {link.stall} ms<br />Changing profiles restarts the match.
      </p>
    {/if}
    <div>
      {stats.profile} replay
      <b class={{ bad: stats.mismatches > 0 }}>{stats.mismatches} mismatches</b>
    </div>
    <div>Checked <b>{stats.ticks} ticks</b></div>
    <div>Behind <b>{stats.lag} ms · Peak {stats.peak} ms</b></div>
    {#if !playing && attempts}
      <div>Blue returns <b>{blue.landed} / {attempts} in</b></div>
      <div>{blue.out} out · {blue.short} short · {blue.missed} missed</div>
    {/if}
  </aside>
{/if}

<style>
  aside {
    position: absolute;
    top: 5.5rem;
    left: var(--edge);
    width: min(18rem, 80vw);
    padding: 1.1rem;
    border-radius: 1.6rem;
    corner-shape: superellipse(1.5);
    color: #c9d9ed;
    background: #102640eb;
    font-size: .82rem;
    font-variant-numeric: tabular-nums;
    line-height: 1.55;
    backdrop-filter: blur(15px);
  }

  .playing {
    top: var(--edge);
    width: 15rem;
    pointer-events: none;
  }

  h2, div {
    display: flex;
    gap: .35rem;
    justify-content: space-between;
    align-items: center;
  }

  h2 {
    margin: 0 0 .65rem;
    color: white;
    font-size: 1rem;
  }

  span {
    color: #abd6ff;
    font-size: .8rem;
  }

  b {
    color: white;
  }

  .bad {
    color: #ffa290;
  }

  button {
    flex: 1;
    padding: .5rem;
    border: 0;
    border-radius: .85rem;
    color: white;
    background: #ffffff10;
    font: inherit;
    font-weight: 650;
    cursor: default;
  }

  button:hover {
    background: #ffffff25;
  }

  button[aria-pressed=true] {
    color: #142a46;
    background: #f0f7ff;
  }
</style>
