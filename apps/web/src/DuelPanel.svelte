<script lang="ts">
  import { DUEL_PROFILES, type DuelProfile, type Match } from "@table-tennis/game";
  import { onMount } from "svelte";

  import { links, type Profile } from "./online/link";
  import type { DuelDrill } from "./rendering/court/duel";

  let { drill, playing, hidden, restart, onscore }: {
    drill: DuelDrill;
    playing: boolean;
    hidden: boolean;
    restart: () => void;
    onscore: (match: Match) => void;
  } = $props();

  let copied = $state(false);
  let linkFailed = $state(false);

  async function invite(): Promise<void> {
    if (!drill.network)
      return;
    try {
      await navigator.clipboard.writeText(drill.network.invite);
      copied = true;
    } catch {
      linkFailed = true;
    }
  }

  function connection(): {
      mode: string;
      profile?: Profile;
      p95: number;
      gap: number;
      reconnects: number;
      serve: boolean;
      delay: number;
      error: string;
      ready: boolean;
      playing: boolean;
      tick: number;
      lead: number;
      peak: number;
      corrections: number;
      best: number;
      resets: number;
      rtt: number;
      peer: number;
      rate: string;
      interval: number;
    }
    | undefined {
    const session = drill.network;
    if (!session)
      return;
    const { client, config } = session;
    const { confirmed, lead, peak, corrections } = client.prediction;
    return {
      mode: session.mode,
      profile: config.profile,
      p95: client.p95,
      gap: client.gap,
      reconnects: client.socket.reconnects,
      serve: config.side === "away",
      delay: config.delay,
      error: client.error,
      ready: client.connected,
      playing: client.playing,
      tick: confirmed.tick,
      lead,
      peak: Math.round(100 * peak),
      corrections,
      best: confirmed.best,
      resets: client.mismatches,
      rtt: client.rtt,
      peer: client.peer,
      rate: client.rate.toFixed(1),
      interval: Math.round(client.interval),
    };
  }

  let net = $state.raw(connection());
  const preset = $derived(net?.profile && links[net.profile]);
  const query = $derived(net?.profile ? "link=" + net.profile : "delay=" + net?.delay);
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
    const { service, outcome } = live;
    const match = drill.network?.score ?? live.match;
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
    net = connection();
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
  {#if net}
    <aside
      class={{ playing }}
      aria-label="Network duel"
      data-tick={net.tick}
      data-sync={net.resets}
      data-best={net.best}
      data-live={net.playing}
      data-gap={net.gap}
      data-reconnects={net.reconnects}
      data-connection={net.error}
      data-you={net.rtt}
      data-peer={net.peer}
    >
      <h2>
        You {stats.match.player} – {stats.match.bot} Blue
        <span
          >{net.error ||
            (!net.ready
              ? "Waiting for peer"
              : !net.playing && !stats.match.winner
                ? playing ? "Waiting for play" : "Paused"
                : stats.status)}</span
        >
      </h2>
      {#if !playing}
        {#if net.mode === "solo"}
          <p>Added ping · you / Blue</p>
          <div role="group" aria-label="Added round trip">
            {#each [0, 60, 120, 200] as ms (ms)}
              <a
                href={"?net=solo&delay=" + ms + (net.serve ? "&serve" : "") + "#duel"}
                aria-current={!net.profile && net.delay === ms ? "page" : undefined}
                >{ms ? "+" + ms : "LAN"}</a
              >
            {/each}
          </div>
          <div class="profiles" role="group" aria-label="Uneven connections">
            {#each Object.entries(links) as [key, link] (key)}
              <a
                href={"?net=solo&link=" + key + (net.serve ? "&serve" : "") + "#duel"}
                aria-current={net.profile === key ? "page" : undefined}
                >{link.label}</a
              >
            {/each}
          </div>
          <p>
            {#if preset}
              {preset.you} / {preset.blue}
              ms{preset.jitter ? " · ±20 ms jitter" : ""}{preset.stall ? " · 180 ms stalls" : ""}
            {:else}
              {net.delay ? net.delay + " ms on both connections" : "No added delay"}
            {/if}
          </p>
          <div class="links" role="group" aria-label="First serve">
            <a href={"?net=solo&" + query + "#duel"} aria-current={!net.serve ? "page" : undefined}
              >Blue serves</a
            >
            <a
              href={"?net=solo&" + query + "&serve#duel"}
              aria-current={net.serve ? "page" : undefined}
              >You serve</a
            >
          </div>
        {:else}
          <p>Both players press Start match. Either can pause with Space.</p>
          {#if net.mode === "host"}
            <div>
              <button onclick={invite}>{copied ? "Link copied" : "Copy invite link"}</button>
            </div>
            {#if linkFailed}<input
              readonly
              aria-label="Invite link"
              value={drill.network?.invite}
              onclick={(e) => e.currentTarget.select()}
            />{/if}
          {/if}
        {/if}
        {#if net.mode === "solo"}
          <p>Press <b>L</b> during play to disconnect for 1 s.</p>
        {/if}
        <div>Ping p95 · max gap <b>{net.p95} / {net.gap} ms</b></div>
        <div>Data · update <b>{net.rate} kB/s · {net.interval} ms</b></div>
        <div>Raw corrections &gt; 1 cm <b>{net.corrections} · max {net.peak} cm</b></div>
        <div>Best rally <b>{net.best} returns</b></div>
      {/if}
      <div>Ping · you / Blue <b>{net.rtt} / {net.peer} ms</b></div>
      <div>Server <b>{net.tick} ticks · +{net.lead}</b></div>
      {#if net.reconnects}
        <div>Reconnected <b>{net.reconnects}×</b></div>
      {/if}
      <div>Sync <b class={{ bad: net.resets > 0 }}>{net.resets} mismatches</b></div>
      {#if !playing}
        <div class="links">
          <a href="?net=solo#duel">Solo</a><a href="?net=host#duel">Host</a><a href="/lab#duel"
            >Replay</a
          >
        </div>
      {/if}
    </aside>
  {:else}
    <aside class={{ playing }} aria-label="Input replay" data-tick={stats.ticks}>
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
      {#if !playing}
        <nav><a href="?net=solo#duel">Solo network</a><a href="?net=host#duel">Host 1v1</a></nav>
      {/if}
    </aside>
  {/if}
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

  aside:not(.playing) {
    max-height: calc(100dvh - 13rem);
    overflow: auto;
  }

  p {
    margin: .55rem 0;
  }

  .profiles {
    margin-top: .35rem;
  }

  .profiles a {
    padding-inline: .12rem;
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

  nav, .links {
    display: flex;
    gap: .35rem;
    margin-top: .8rem;
  }

  input {
    width: 100%;
  }

  a {
    text-align: center;
    text-decoration: none;
  }

  nav a:first-child, a[aria-current] {
    color: #142a46;
    background: #d7edff;
  }

  a, button {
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

  a:not([aria-current]):hover, button:hover {
    background: #ffffff25;
  }

  button[aria-pressed=true] {
    color: #142a46;
    background: #f0f7ff;
  }
</style>
