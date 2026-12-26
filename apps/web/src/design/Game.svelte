<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Cloud from "@lucide/svelte/icons/cloud";
  import CloudRain from "@lucide/svelte/icons/cloud-rain";
  import House from "@lucide/svelte/icons/house";
  import LogOut from "@lucide/svelte/icons/log-out";
  import Maximize from "@lucide/svelte/icons/maximize";
  import Minimize from "@lucide/svelte/icons/minimize";
  import MonitorDown from "@lucide/svelte/icons/monitor-down";
  import Play from "@lucide/svelte/icons/play";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Settings from "@lucide/svelte/icons/settings";
  import Shuffle from "@lucide/svelte/icons/shuffle";
  import Snowflake from "@lucide/svelte/icons/snowflake";
  import Sun from "@lucide/svelte/icons/sun";
  import Target from "@lucide/svelte/icons/target";
  import UserRound from "@lucide/svelte/icons/user-round";
  import UserRoundPlus from "@lucide/svelte/icons/user-round-plus";
  import UsersRound from "@lucide/svelte/icons/users-round";
  import {
    decodeLook,
    defaultLook,
    encodeLook,
    opposite,
    servingSeat,
    type Appearance,
    type Difficulty,
    type Match,
    type SeatTicket,
    type Side,
    type SocialAction,
    type SocialState,
  } from "@table-tennis/game";
  import { onMount, tick, untrack } from "svelte";
  import { fade, fly } from "svelte/transition";

  import { Mixer } from "../audio/mixer";
  import { musicScene } from "../audio/music";
  import { createFrameMeter } from "../frame-rate";
  import { NetworkReport } from "../online/diagnostics";
  import { readLook, saveLook } from "../online/profile";
  import { Social, type ConnectionState } from "../online/social";
  import type { DuelClient } from "../online/client";
  import type { Weather } from "../rendering/court/weather";

  import Backdrop from "./Backdrop.svelte";
  import Character from "./Character.svelte";
  import Court from "./Court.svelte";
  import { watchInstall, type InstallPrompt } from "./install";
  import Lobby from "./Lobby.svelte";
  import Menu from "./Menu.svelte";
  import { arrive, depart, reducedMotion, type Direction } from "./motion";
  import NetworkPanel from "./NetworkPanel.svelte";
  import Portrait from "./Portrait.svelte";
  import PreferencesPanel from "./Preferences.svelte";
  import Segments from "./Segments.svelte";
  import { changed, defaults, readPreferences, savePreferences, type Session } from "./session";
  import Tooltip from "./Tooltip.svelte";
  import "./design.css";
  import "./lobby.css";

  const modes = [
    { name: "Singleplayer", icon: UserRound, action: () => show("Singleplayer") },
    { name: "Multiplayer", icon: UsersRound, action: () => show("Multiplayer") },
    { name: "Training", icon: Target, action: () => show("Training") },
  ];
  const exit = { name: "Main menu", icon: House, action: leave };
  let session = $state.raw<Session>();
  const social = new Social();
  let look = $state.raw<Appearance>(defaultLook);
  let loadingLook = $state(true);
  let saving = $state(false);
  const audio = new Mixer();
  let connection = $state<ConnectionState>("Connecting");
  let people = $state.raw<SocialState>();
  let notice = $state("");
  let noticeTimer = 0;
  let waiting = $state("");
  let starting = false;
  let departing = "";
  const lobby = $derived(people?.lobby);
  const online = $derived(!!session?.ticket);
  const rival = $derived(rivalName(people));
  const toLobby = { name: "Back to lobby", icon: UsersRound, action: returnToLobby };
  const quit = { name: "Leave match", icon: LogOut, action: leaveLobby };
  const join = [{ name: "Enter match", icon: Play, action: () => show("Playing") }, toLobby];
  const rematch = { name: "Rematch", icon: RotateCcw, action: restart };
  const again = $derived(online ? [toLobby, quit] : [rematch, exit]);
  let score = $state.raw<Match>();
  const pauseOptions = $derived(pauseMenu());

  function pauseMenu(): typeof exit[] {
    const resume = { name: "Resume", icon: Play, action: back };
    const options = { name: "Settings", icon: Settings, action: () => show("Settings") };
    if (online)
      return [resume, options, toLobby, quit];
    if (score)
      return [resume, options, exit];
    return [resume, options, { ...rematch, name: "Restart" }, exit];
  }

  const skies = { Sunny: Sun, Cloudy: Cloud, Rain: CloudRain, Snow: Snowflake };
  const weatherOptions = { Random: Shuffle, ...skies };
  type Mode = "Singleplayer" | "Training";
  type Page = "Play"
    | "Character"
    | "Multiplayer"
    | "Match ready"
    | Mode
    | "Settings"
    | "Paused"
    | "Playing"
    | "Result";
  let page = $state<Page>("Play");
  let menuRevision = $state(0);
  let direction = $state<Direction>(0);
  let previous = $state<Page>("Play");
  let choice = $state(0);
  let weather = $state<Weather | "Random">("Random");
  let fullscreen = $state(!!document.fullscreenElement);
  let installPrompt = $state.raw<InstallPrompt>();
  let escapeLocked = $state(false);
  const keyboard = (navigator as Navigator
  & {
    keyboard?: { lock(keys: string[]): Promise<void>; unlock(): void };
  }).keyboard;
  let settings = $state(readPreferences());
  const modified = $derived(changed(settings));
  $effect(() => savePreferences(settings));
  $effect(
    () =>
      audio.update(
        settings,
        musicScene(page, page === "Settings" ? previous : page, weather, session),
      ),
  );

  let fps = $state<number | null>(null);
  const meter = createFrameMeter((value) => fps = value);
  const playing = $derived(page === "Playing");
  const finished = $derived(page === "Result");
  let client = $state.raw<DuelClient>();
  let report = $state.raw<NetworkReport>();
  const currentReport = $derived(report?.id === session?.ticket?.reportId ? report : undefined);

  $effect(() => {
    const ticket = session?.ticket;
    if (!ticket || !client || !settings.recordNetwork || finished)
      return;
    const log = untrack(() => currentReport) ?? new NetworkReport(ticket.reportId, ticket.side);
    report = log;
    return log.record(client);
  });

  // In menus the 3D background may be still. Sample the UI cadence there,
  // and count actual court renders during play using the existing frame loop.
  $effect(() => {
    meter.reset();
    if (!settings.showFps || playing)
      return;
    let frame = requestAnimationFrame(sample);
    function sample(time: number): void {
      meter.frame(time);
      frame = requestAnimationFrame(sample);
    }
    return () => cancelAnimationFrame(frame);
  });

  let format = $state("1v1");
  let difficulty = $state<Difficulty>("Medium");
  let first = $state<Side>(Math.random() < 0.5 ? "player" : "bot");
  let drill = $state("Ball machine");
  let feed = $state("Centre");
  let serve = $state("Two each");
  let block = $state(true);
  let court = $state<ReturnType<typeof Court>>();
  let gameId = $state(0);
  let entering = $state(false);
  let escapeResume = false;
  let playable = $state(true);
  let failure = $state("");
  let main: HTMLElement;
  let menu = $state<ReturnType<typeof Menu>>();
  const doubles = $derived(session?.view === "doubles");
  const server = $derived(score && doubles ? servingSeat(score) : undefined);
  const title = $derived(
    page === "Result"
      ? resultTitle(score?.winner)
      : page === "Multiplayer" && lobby ? "Lobby" : page,
  );

  onMount(() => watchInstall((prompt) => installPrompt = prompt));

  onMount(() => {
    const stopAudio = audio.mount();
    reconnect();
    const hide = () => social.dispose();
    function restore(event: PageTransitionEvent): void {
      if (event.persisted)
        reconnect();
    }
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
      stopAudio();
      clearTimeout(noticeTimer);
      social.dispose();
    };
  });

  function rivalName(data?: SocialState): string {
    if (!data?.lobby)
      return "Opponent";
    const { host, guest } = data.lobby;
    return host.id === data.me.id ? guest?.name ?? "Opponent" : host.name;
  }

  function reconnect(): void {
    social.connect(receive);
    if (!saving)
      void loadProfile();
  }

  function wear(next: Appearance): void {
    look = next;
    social.dress(encodeLook(next));
  }

  async function loadProfile(): Promise<void> {
    loadingLook = true;
    try {
      wear(await readLook());
    } catch {
      notify("Couldn’t load your character");
    } finally {
      loadingLook = false;
    }
  }

  async function saveProfile(next: Appearance): Promise<void> {
    if (saving)
      return;
    saving = true;
    try {
      await saveLook(next);
      wear(next);
      if (page === "Character")
        show("Play");
    } catch {
      notify("Couldn’t save your character. Try again.");
    } finally {
      saving = false;
    }
  }

  function send(action: SocialAction): void {
    if (action.type === "start")
      starting = true;
    if (action.type === "create" || action.type === "invite")
      audio.play("click");
    if (action.type === "cancel" || action.type === "decline")
      audio.play("back");
    social.send(action);
  }

  function notify(message: string): void {
    notice = message;
    clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => notice = "", 3400);
  }

  function receive(state: ConnectionState, data?: SocialState): void {
    connection = state;
    if (state === "Other tab") {
      people = undefined;
      if (online)
        leave();
      return;
    }
    if (!data) {
      if (online)
        pause();
      return;
    }
    updateLobby(data);
  }

  function lobbySounds(data: SocialState): void {
    if (data.invite && data.invite.id !== people?.invite?.id)
      audio.play("on");
    const before = people?.lobby;
    if (before && data.lobby && before.host.id === data.me.id) {
      if (!before.guest && data.lobby.guest)
        audio.play("click");
      if (
        before.ready !== data.lobby.ready &&
        !before.ticket &&
        before.options.first === data.lobby.options.first &&
        before.options.weather === data.lobby.options.weather
      )
        audio.play(data.lobby.ready ? "on" : "off");
    }
  }

  function updateLobby(data: SocialState): void {
    if (departing && data.lobby?.id === departing) {
      send({ type: "leave", lobby: departing });
      return;
    }
    departing = "";
    lobbySounds(data);
    const before = people?.lobby;
    people = data;
    const table = data.lobby;
    const ticket = table?.ticket;
    if (data.notice)
      notify(data.notice);
    if (ticket && session?.ticket?.token !== ticket.token)
      enterOnline(ticket);
    else if (!ticket && online) {
      leave();
      if (table)
        show("Multiplayer", true);
    } else if (table && !before)
      show("Multiplayer");
    else if (before && !table)
      show("Play");
    starting = false;
  }

  function enterOnline(ticket: SeatTicket): void {
    client = undefined;
    const capture = starting && document.hasFocus();
    gameId++;
    entering = true;
    score = undefined;
    notice = "";
    waiting = "Connecting…";
    session = { view: "duel", ticket, weather: ticket.weather, block: true };
    show(capture ? "Playing" : "Match ready");
  }

  function network(live: boolean, connected: boolean, error: string): void {
    waiting = live ? "" : error || (connected ? "Waiting for " + rival : "Connecting to " + rival);
  }

  function leaveLobby(): void {
    if (!lobby)
      return;
    departing = lobby.id;
    send({ type: "leave", lobby: departing });
    if (connection !== "Online") {
      people = undefined;
      leave();
    }
  }

  function returnToLobby(): void {
    if (lobby)
      send({ type: "return", lobby: lobby.id });
  }

  $effect(() => social.playing(!!session && !session.ticket));

  function resultTitle(winner?: Side): string {
    if (online)
      return winner === "player" ? "You win" : "You lose";
    if (doubles)
      return winner === "player" ? "Blue wins" : "Orange wins";
    return winner === "player" ? "You win" : "Bot wins";
  }

  const home = $derived(page === "Play");
  const sky = $derived(menuWeather());

  function menuWeather(): Weather {
    if (page === "Multiplayer")
      return lobby && lobby.options.weather !== "Random" ? lobby.options.weather : "Sunny";
    return home || weather === "Random" ? "Sunny" : weather;
  }

  const Full = $derived(fullscreen ? Minimize : Maximize);

  function resetSettings(): void {
    Object.assign(settings, defaults);
    void tick().then(() => audio.play("reset"));
    main.querySelector<HTMLInputElement>("section:not([inert]) input")?.focus({
      preventScroll: true,
    });
  }

  function mainChoice(next: Page): number {
    return next === "Training" ? 2 : next === "Multiplayer" ? 1 : 0;
  }

  function transitionSound(next: Page): void {
    if (next === "Result")
      return audio.play(score?.winner === "player" ? "win" : "lose");
    if (next === "Playing")
      return audio.play(page === "Paused" && !entering ? "resume" : "start");
    if (next === "Play" || page === "Settings")
      return audio.play("back");
    if (next === "Paused")
      return audio.play("pause");
    if (next !== "Match ready")
      audio.play("click");
  }

  function show(next: Page, quiet = false): void {
    if (page === next)
      return;
    if (!quiet)
      transitionSound(next);
    direction = page === "Playing" || next === "Playing"
      ? 0
      : page === "Settings" || next === "Play" ? -1 : 1;
    if (next === "Settings")
      previous = page;
    if (home && next !== "Settings" && next !== "Character")
      choice = mainChoice(next);
    if (next !== "Playing") {
      // A quick return can reverse the previous outro. Start with a fresh selection.
      menuRevision++;
      escapeResume = false;
    }
    page = next;
    failure = "";
    void tick().then(() => {
      if (next !== page || !document.hasFocus())
        return;
      main.focus({ preventScroll: true });
    });
  }

  function back(): void {
    if (page === "Character" && saving)
      return;
    if (page === "Multiplayer" && lobby)
      leaveLobby();
    else if (page === "Match ready")
      returnToLobby();
    else if (page === "Settings")
      show(previous);
    else if (page === "Playing")
      show("Paused");
    else if (page === "Paused")
      show("Playing");
    else
      show("Play");
  }

  function mute(): void {
    settings.muted = !(settings.muted || settings.volume === 0);
    if (!settings.volume)
      settings.volume = defaults.volume;
  }

  function dismissSetup(node: HTMLElement): ReturnType<typeof fly> {
    return fly(node, { x: -24, duration: entering && !reducedMotion() ? 200 : 0 });
  }

  function start(): void {
    gameId++;
    entering = true;
    const list = Object.keys(skies) as Weather[];
    const light = weather === "Random"
      ? list[Math.floor(Math.random() * list.length)] ?? "Sunny"
      : weather;
    if (page === "Singleplayer")
      session = {
        view: format === "2v2" ? "doubles" : "match",
        look,
        weather: light,
        match: { first, difficulty },
        block: true,
      };
    else if (drill === "Serve")
      session = {
        view: "serve",
        look,
        weather: light,
        serve: serve === "Two each" ? "alternate" : serve === "You" ? "player" : "bot",
        block,
      };
    else
      session = {
        view: drill === "Rally" ? "rally" : "machine",
        look,
        weather: light,
        alternate: feed === "Alternate",
        block,
      };
    show("Playing");
  }

  function restart(): void {
    if (!session)
      return;
    const match = session.match;
    if (match)
      first = opposite(match.first);
    session = { ...session, match: match ? { difficulty: match.difficulty, first } : undefined };
    audio.play("start");
    show("Playing", true);
  }

  function leave(): void {
    court?.freeze();
    client = undefined;
    entering = false;
    session = undefined;
    score = undefined;
    first = Math.random() < 0.5 ? "player" : "bot";
    show("Play");
  }

  function updateScore(next: Match | undefined): void {
    if (!session)
      return;
    score = next;
    if (next?.winner)
      show("Result");
  }

  function pause(denied = false): void {
    if (page !== "Playing")
      return;
    const retry = escapeResume;
    show("Paused");
    if (denied)
      failure = retry
        ? "Press Space or click Resume"
        : "Allow mouse control and select Resume to retry";
  }

  async function fullscreenChanged(): Promise<void> {
    fullscreen = !!document.fullscreenElement;
    escapeLocked = false;
    if (!fullscreen) {
      keyboard?.unlock();
      pause();
      return;
    }
    if (!keyboard?.lock)
      return;
    try {
      await keyboard.lock(["Escape"]);
      escapeLocked = !!document.fullscreenElement;
    } catch {
      // The browser keeps Escape. Space still pauses inside fullscreen.
    }
  }

  function playKey(event: KeyboardEvent): void {
    if (event.code === "F2" && online) {
      event.preventDefault();
      if (!event.repeat)
        settings.showNetwork = !settings.showNetwork;
      return;
    }
    if (event.code === "KeyM" && !event.repeat)
      mute();
    if (event.code === "KeyF" && !event.repeat)
      void toggleFullscreen();
    if (event.code === "Space" && page === "Playing") {
      event.preventDefault();
      if (!event.repeat)
        back();
    }
  }

  function keys(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey)
      return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (event.repeat)
        return;
      if (home && fullscreen)
        void toggleFullscreen();
      else if (page !== "Result") {
        escapeResume = page === "Paused";
        back();
      }
      return;
    }
    if (page === "Playing")
      return playKey(event);
    if (page === "Paused")
      playKey(event);
    if (home || page === "Paused" || page === "Result" || page === "Match ready")
      menu?.keys(event);
  }

  async function install(): Promise<void> {
    const request = installPrompt;
    if (!request)
      return;
    installPrompt = undefined;
    try {
      await request.prompt();
    } catch {
      notify("Try installing from your browser menu");
    }
  }

  async function toggleFullscreen(): Promise<void> {
    audio.play("click");
    try {
      if (document.fullscreenElement)
        await document.exitFullscreen();
      else
        await document.documentElement.requestFullscreen();
    } catch {
      failure = "Fullscreen unavailable";
    }
  }
</script>

<svelte:head>
  <title>Table Tennis</title>
</svelte:head>
<svelte:window onkeydown={keys} onblur={() => pause()} />
<svelte:document onfullscreenchange={fullscreenChanged} onvisibilitychange={meter.reset} />

{#snippet counter()}
  {#if settings.showFps}
    <div class="fps glass" aria-live="off"><b>{fps ?? "–"}</b> FPS</div>
  {/if}
{/snippet}

{#snippet fullButton()}
  <button
    class="glass square"
    aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
    onclick={toggleFullscreen}
  >
    <Full />
  </button>
{/snippet}

<main bind:this={main} class={["design", { customizing: page === "Character" }]} tabindex="-1">
  {#if session}
    <div class={["court", { entering }]} out:fade={{ duration: reducedMotion() ? 0 : 320 }}>
      {#key gameId}
        <Court
          bind:this={court}
          sounds={audio.contacts}
          {session}
          {settings}
          meter={settings.showFps ? meter : undefined}
          paused={page !== "Playing"}
          result={page === "Result"}
          onready={() => entering = false}
          onpause={pause}
          onscore={updateScore}
          onnetwork={network}
          onclient={(value) => client = value}
          onmanual={() => settings.automatic = false}
          unavailable={() => {
            if (online)
              leaveLobby();
            leave();
            failure = "WebGL 2 unavailable";
          }}
        />
      {/key}
    </div>
  {/if}
  <div class={["scenery", { covered: !!session && !entering }]}>
    <Backdrop
      active={!session}
      still={page === "Settings" || page === "Character"}
      editing={page === "Character"}
      paddle={look.paddle}
      weather={sky}
      unavailable={() => playable = false}
    />
  </div>

  {#if client &&
    (playing
      ? settings.showNetwork
      : (page === "Paused" || finished) && (settings.showNetwork || currentReport))}
    <NetworkPanel
      {client}
      {playing}
      {finished}
      recording={settings.recordNetwork && !finished}
      fps={settings.showFps}
      report={currentReport}
    />
  {/if}

  {#if playing}
    {@render counter()}
    {#if score}
      <output class="score glass" aria-label="Match score">
        {#if server}
          <div class="team blue">
            <span class={{ serving: server === "home:1" }}>You</span>
            <span class={{ serving: server === "home:2" }}>Partner</span>
          </div>
        {:else}
          <span class={{ serving: score.server === "player" }}>You</span>
        {/if}
        <b>{score.player}</b><i aria-hidden="true"></i><b>{score.bot}</b>
        {#if server}
          <div class="team orange">
            <span class={{ serving: server === "away:1" }}>Bot 1</span>
            <span class={{ serving: server === "away:2" }}>Bot 2</span>
          </div>
        {:else}
          <span class={["opponent", { serving: score.server === "bot" }]}
            >{online ? rival : "Bot"}</span
          >
        {/if}
      </output>
    {/if}
    {#if online && waiting}
      <div class="glass waiting" aria-live="polite">{waiting}</div>
    {/if}
    <div class="hint">
      <kbd>{fullscreen && !escapeLocked ? "Space" : "Esc"}</kbd> Pause
      {#if !fullscreen}<kbd>F</kbd> Fullscreen{/if}
    </div>
  {:else}
    <div class="menus" out:dismissSetup>
      <header>
        {#if home}
          <div class="glass account">
            <button
              class={["profile", { linked: connection === "Online" }]}
              aria-label="Edit character"
              data-character={encodeLook(look)}
              disabled={loadingLook || saving}
              onclick={() => show("Character")}
            >
              <div class="portrait">
                <Portrait {look} />
              </div>
              <span dir="auto">{people?.me.name ?? "You"}</span>
            </button>
            <button class="friends" aria-label="Online players" onclick={() => show("Multiplayer")}>
              <UserRoundPlus size={21} />
              {#if people && connection === "Online"}<small>{people.people.length}</small>{/if}
            </button>
          </div>
        {:else if page === "Multiplayer" && lobby}
          <button class="back glass" onclick={leaveLobby}>
            <LogOut size={21} /><span>Leave lobby</span>
          </button>
        {:else if page !== "Paused" && page !== "Result" && page !== "Match ready"}
          <button class="back glass" disabled={page === "Character" && saving} onclick={back}>
            <ArrowLeft size={21} /><span>Back</span>
          </button>
        {/if}
        <div class="tools">
          {@render counter()}
          {#if home && installPrompt && !fullscreen}
            <Tooltip label="Install app" below>
              {#snippet children(id)}
                <button
                  class="glass square"
                  aria-labelledby={id}
                  data-cue="click"
                  onclick={install}
                >
                  <MonitorDown />
                </button>
              {/snippet}
            </Tooltip>
          {/if}
          {#if page !== "Settings" && page !== "Character" && page !== "Paused" && page !== "Result"}
            <button class="glass square" aria-label="Settings" onclick={() => show("Settings")}>
              <Settings />
            </button>
          {/if}
          {@render fullButton()}
        </div>
      </header>

      {#key menuRevision}
        <section
          class={{
            home,
            locker: page === "Character",
            wide: page === "Settings" || page === "Multiplayer",
            social: page === "Multiplayer",
          }}
          aria-label={page}
          in:arrive={direction}
          out:depart={direction}
        >
          {#if page !== "Character"}
            <div class="heading">
              <h1>{title}{#if home}<i aria-hidden="true"></i>{/if}</h1>
              {#if page === "Settings" && modified}
                <Tooltip label="Reset settings">
                  {#snippet children(id)}
                    <button class="glass reset" aria-labelledby={id} onclick={resetSettings}>
                      <RotateCcw size={19} />
                    </button>
                  {/snippet}
                </Tooltip>
              {/if}
            </div>
          {/if}
          {#if page === "Character"}
            <Character {look} {saving} save={(next) => void saveProfile(next)} />
          {:else if home}
            <Menu bind:this={menu} label="Play" items={modes} initial={choice} />
          {:else if page === "Multiplayer"}
            <Lobby
              data={people}
              {connection}
              {reconnect}
              {send}
              {playable}
              icons={weatherOptions}
            />
          {:else if page === "Paused" || page === "Result" || page === "Match ready"}
            {#if score}
              <output class="summary" aria-label="Match score">
                <span>{doubles ? "Blue" : "You"}</span><b>{score.player} – {score.bot}</b><span
                  class="opponent"
                  >{doubles ? "Orange" : online ? rival : "Bot"}</span
                >
                <span class="difficulty">{online ? "1v1" : score.difficulty}</span>
              </output>
            {/if}
            {#if page === "Match ready"}
              <Menu bind:this={menu} label="Join match" items={join} />
            {:else if page === "Result"}
              <Menu bind:this={menu} label="Result" items={again} />
            {:else}
              <Menu bind:this={menu} label="Pause" items={pauseOptions} />
            {/if}
          {:else if page === "Settings"}
            <PreferencesPanel bind:settings {mute} {report} />
          {:else}
            <div class="panel">
              <i class="glass surface"></i>
              {#if page === "Training"}
                <Segments
                  label="Drill"
                  items={["Ball machine", "Rally", "Serve"]}
                  value={drill}
                  change={(v) => drill = v}
                />
                <div class="drill-options" inert={drill === "Rally"}>
                  <div>
                    {#if drill === "Serve"}
                      <Segments
                        label="Server"
                        items={["Two each", "You", "Bot"]}
                        value={serve}
                        change={(v) => serve = v}
                      />
                    {:else}
                      <Segments
                        label="Feed"
                        items={["Centre", "Alternate"]}
                        value={feed}
                        change={(v) => feed = v}
                      />
                    {/if}
                  </div>
                </div>
                <button
                  class="toggle"
                  role="switch"
                  aria-checked={block}
                  onclick={() => block = !block}
                >
                  <span>Soft block</span><i></i>
                </button>
              {:else}
                <div class="setup-pair">
                  <Segments
                    label="Format"
                    items={["1v1", "2v2"]}
                    value={format}
                    change={(v) => format = v}
                  />
                  <Segments
                    label="First serve"
                    items={["You", "Bot"]}
                    value={first === "player" ? "You" : "Bot"}
                    change={(v) => first = v === "You" ? "player" : "bot"}
                  />
                </div>
                <Segments
                  label="Difficulty"
                  items={["Easy", "Medium", "Hard"]}
                  value={difficulty}
                  change={(v) => difficulty = v as Difficulty}
                />
              {/if}
              <Segments
                label="Weather"
                items={Object.keys(weatherOptions)}
                icons={weatherOptions}
                value={weather}
                change={(v) => weather = v as typeof weather}
              />
              <button class="glass primary row" disabled={!playable} onclick={start}>
                <Play /><span
                  >{page === "Training" ? "Start training" : "Start match"}</span
                ><ArrowRight />
              </button>
            </div>
          {/if}
        </section>
      {/key}
    </div>
  {/if}
  {#if !session && connection === "Online" && people?.invite}
    {let invite = $derived(people.invite)}
    {#key invite.id}
      <aside
        class="glass invite-card"
        aria-label="Match invitation"
        aria-live="polite"
        transition:fly={{ y: 14, duration: reducedMotion() ? 0 : 230 }}
      >
        <div class="person">
          <i class="initial" data-character={invite.from.character}>
            <Portrait look={decodeLook(invite.from.character) ?? defaultLook} />
          </i>
          <div class="identity">
            <b dir="auto">{invite.from.name}</b><small
              >Invited you to play · 1v1 · {invite.options.weather}</small
            >
          </div>
        </div>
        <div class="invite-actions">
          <button class="mini" onclick={() => send({ type: "decline", invitation: invite.id })}>
            Decline
          </button>
          <button
            class="glass primary"
            disabled={!playable}
            onclick={() => send({ type: "accept", invitation: invite.id })}
          >
            Accept
          </button>
        </div>
      </aside>
    {/key}
  {:else if notice && !session}
    <div
      class="glass notice"
      aria-live="polite"
      transition:fly={{ y: 10, duration: reducedMotion() ? 0 : 200 }}
    >
      {notice}
    </div>
  {/if}
  {#if failure || !playable}
    <p role="status">{failure || "WebGL 2 unavailable"}</p>
  {/if}
</main>
