<script lang="ts">
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Check from "@lucide/svelte/icons/check";
  import Crown from "@lucide/svelte/icons/crown";
  import Play from "@lucide/svelte/icons/play";
  import Shuffle from "@lucide/svelte/icons/shuffle";
  import UserRoundPlus from "@lucide/svelte/icons/user-round-plus";
  import UsersRound from "@lucide/svelte/icons/users-round";
  import {
    decodeLook,
    defaultLook,
    type PlayerCard,
    type SocialAction,
    type SocialState,
    type TableOptions,
  } from "@table-tennis/game";
  import { fade } from "svelte/transition";

  import type { ConnectionState } from "../online/social";

  import { reducedMotion } from "./motion";
  import Portrait from "./Portrait.svelte";
  import Segments from "./Segments.svelte";

  let { data, connection, icons, send, reconnect, playable }: {
    data?: SocialState;
    connection: ConnectionState;
    icons: Record<string, typeof Shuffle>;
    send: (action: SocialAction) => void;
    reconnect: () => void;
    playable: boolean;
  } = $props();

  let draft = $state<TableOptions>({ weather: "Random", first: "Random" });
  const lobby = $derived(data?.lobby);
  const host = $derived(!lobby || lobby.host.id === data?.me.id);
  const connected = $derived(connection === "Online" && !!data);
  const options = $derived(lobby?.options ?? draft);
  const people = $derived(data?.people ?? []);
  const guest = $derived(lobby?.guest);
  const ready = $derived(!!lobby?.ready);
  const pending = $derived(lobby?.outgoing);

  function change(patch: Partial<TableOptions>): void {
    const next = { ...options, ...patch };
    if (next.first === options.first && next.weather === options.weather)
      return;
    if (lobby)
      send({ type: "settings", lobby: lobby.id, options: patch });
    else
      draft = next;
  }
</script>

{#snippet avatar(person: PlayerCard)}
  <i class="initial" aria-hidden="true" data-character={person.character}>
    <Portrait look={decodeLook(person.character) ?? defaultLook} />
  </i>
{/snippet}

{#snippet seat(person: PlayerCard, role: string)}
  <div class="person">
    {@render avatar(person)}
    <div class="identity">
      <b dir="auto">{person.name}</b>
      <small
        >{person.id === data?.me.id
          ? "You"
          : person.status === "Reconnecting" ? "Reconnecting…" : "Connected"}</small
      >
    </div>
    <div class={["tag", { ready: role === "Ready" }]}>
      {#if role === "Host"}
        <Crown size={16} />
      {:else if role === "Ready"}
        <Check size={16} />
      {/if}
      {role}
    </div>
  </div>
{/snippet}

<div class="lobby-grid">
  <div class="panel setup">
    <i class="glass surface"></i>
    <div class="match-line"><b>Singles</b><span>First to 11</span><em>1v1</em></div>
    {#if lobby}
      <div class="seats" in:fade={{ duration: reducedMotion() ? 0 : 200 }}>
        {@render seat(lobby.host, "Host")}
        {#if guest}
          {@render seat(guest, guest.status === "Reconnecting" ? "Away" : ready ? "Ready" : "Not ready")}
        {:else}
          <div class="person open-seat">
            <i class="initial"><UserRoundPlus size={21} /></i>
            <div class="identity">
              <b>{pending?.name ?? "Open seat"}</b>
              <small>{pending ? "Invitation sent" : "Waiting for a player"}</small>
            </div>
            {#if pending}
              <button
                class="mini"
                disabled={!connected}
                onclick={() => lobby && send({ type: "cancel", lobby: lobby.id })}
              >
                Cancel
              </button>
            {/if}
          </div>
        {/if}
      </div>
    {/if}
    {#if host}
      <Segments
        label="First serve"
        items={["Random", "Host", "Guest"]}
        value={options.first}
        change={(first) => change({ first: first as TableOptions["first"] })}
      />
      <Segments
        label="Weather"
        items={Object.keys(icons)}
        {icons}
        value={options.weather}
        change={(weather) => change({ weather: weather as TableOptions["weather"] })}
      />
      <button
        class="glass primary row"
        disabled={!connected || !playable || !!(lobby && (!ready || guest?.status === "Reconnecting"))}
        onclick={() => send(lobby ? { type: "start", lobby: lobby.id } : { type: "create", options: draft })}
      >
        {#if lobby}
          <Play />
        {:else}
          <UsersRound />
        {/if}
        <span>{lobby ? "Start match" : "Create lobby"}</span><ArrowRight />
      </button>
    {:else}
      <div class="rules">
        <strong>First serve <output>{options.first}</output></strong>
        <strong>Weather <output>{options.weather}</output></strong>
      </div>
      <button
        class="row toggle readiness"
        role="switch"
        aria-label="Mark as ready"
        aria-checked={ready}
        disabled={!connected || !playable}
        onclick={() => lobby && send({ type: "ready", lobby: lobby.id, active: !ready, options })}
      >
        <span>{ready ? "Ready" : "Mark as ready"}</span> <i aria-hidden="true"></i>
      </button>
    {/if}
  </div>
  <div class="panel roster" aria-label="Online players">
    <i class="glass surface"></i>
    <strong>Online <output>{connected ? people.length : "–"}</output></strong>
    {#if !connected}
      {#if connection === "Other tab"}
        <div class="empty">
          <span>Active in another tab</span><button class="mini" onclick={reconnect}>
            Use this tab
          </button>
        </div>
      {:else}
        <div class="empty">{connection}…</div>
      {/if}
    {:else if !people.length}
      <div class="empty">
        <UsersRound size={32} />{guest ? "No other players online" : "No one else online"}
      </div>
    {:else}
      <div class="people">
        {#each people as person (person.id)}
          <div class="person" in:fade={{ duration: reducedMotion() ? 0 : 200 }}>
            {@render avatar(person)}
            <div class="identity">
              <b dir="auto">{person.name}</b><small
                class={{ available: person.status === "Online" }}
                >{person.id === guest?.id || person.id === lobby?.host.id
                  ? "In your lobby"
                  : person.status}</small
              >
            </div>
            {#if host && lobby && !guest && person.status === "Online" && !pending}
              <button
                class="mini"
                aria-label={"Invite " + person.name}
                onclick={() => lobby && send({ type: "invite", lobby: lobby.id, player: person.id })}
              >
                <UserRoundPlus size={17} /> Invite
              </button>
            {:else if pending?.id === person.id}
              <span class="tag">Invited</span>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
