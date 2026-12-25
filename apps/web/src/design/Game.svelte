<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Cloud from "@lucide/svelte/icons/cloud";
  import CloudRain from "@lucide/svelte/icons/cloud-rain";
  import House from "@lucide/svelte/icons/house";
  import Maximize from "@lucide/svelte/icons/maximize";
  import Minimize from "@lucide/svelte/icons/minimize";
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
  import Volume2 from "@lucide/svelte/icons/volume-2";
  import {
    opposite,
    servingSeat,
    type Difficulty,
    type Match,
    type Side,
  } from "@table-tennis/game";
  import { tick } from "svelte";
  import { fade, fly } from "svelte/transition";

  import { createFrameMeter } from "../frame-rate";
  import type { Weather } from "../rendering/court/weather";

  import avatar from "./avatar.svg";
  import Backdrop from "./Backdrop.svelte";
  import Court from "./Court.svelte";
  import Menu from "./Menu.svelte";
  import { arrive, depart, reducedMotion, type Direction } from "./motion";
  import Segments from "./Segments.svelte";
  import { defaults, readPreferences, savePreferences, type Session } from "./session";
  import Tooltip from "./Tooltip.svelte";
  import "./design.css";

  const modes = [
    { name: "Singleplayer", icon: UserRound, action: () => show("Singleplayer") },
    { name: "Multiplayer", icon: UsersRound },
    { name: "Training", icon: Target, action: () => show("Training") },
  ];
  const exit = { name: "Main menu", icon: House, action: leave };
  const again = [{ name: "Rematch", icon: RotateCcw, action: restart }, exit];
  let score = $state.raw<Match>();
  const pauseOptions = $derived([
    { name: "Resume", icon: Play, action: back },
    { name: "Settings", icon: Settings, action: () => show("Settings") },
    ...score ? [] : [{ name: "Restart", icon: RotateCcw, action: restart }],
    exit,
  ]);
  const skies = { Sunny: Sun, Cloudy: Cloud, Rain: CloudRain, Snow: Snowflake };
  const weatherOptions = { Random: Shuffle, ...skies };
  type Mode = "Singleplayer" | "Training";
  type Page = "Play" | Mode | "Settings" | "Paused" | "Playing" | "Result";
  let page = $state<Page>("Play");
  let menuRevision = $state(0);
  let direction = $state<Direction>(0);
  let previous: Page = "Play";
  let choice = $state(0);
  let weather = $state<Weather | "Random">("Random");
  let fullscreen = $state(!!document.fullscreenElement);
  let escapeLocked = $state(false);
  const keyboard = (navigator as Navigator
  & {
    keyboard?: { lock(keys: string[]): Promise<void>; unlock(): void };
  }).keyboard;
  const settings = $state(readPreferences());
  const modified = $derived(
    settings.sensitivity !== defaults.sensitivity ||
      settings.automatic !== defaults.automatic ||
      settings.volume !== defaults.volume ||
      settings.muted !== defaults.muted ||
      settings.showFps !== defaults.showFps,
  );
  $effect(() => savePreferences(settings));

  let fps = $state<number | null>(null);
  const meter = createFrameMeter((value) => fps = value);
  const playing = $derived(page === "Playing");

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
  let session = $state.raw<Session>();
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
  const title = $derived(page === "Result" ? resultTitle(score?.winner) : page);

  function resultTitle(winner?: Side): string {
    if (doubles)
      return winner === "player" ? "Blue wins" : "Orange wins";
    return winner === "player" ? "You win" : "Bot wins";
  }

  const home = $derived(page === "Play");
  const sky = $derived(home || weather === "Random" ? "Sunny" : weather);
  const Full = $derived(fullscreen ? Minimize : Maximize);

  function resetSettings(): void {
    Object.assign(settings, defaults);
    main.querySelector<HTMLInputElement>("section:not([inert]) input")?.focus({
      preventScroll: true,
    });
  }

  function show(next: Page): void {
    if (page === next)
      return;
    direction = page === "Playing" || next === "Playing"
      ? 0
      : page === "Settings" || next === "Play" ? -1 : 1;
    if (next === "Settings")
      previous = page;
    if (home && next !== "Settings")
      choice = next === "Training" ? 2 : 0;
    if (next !== "Playing") {
      // A quick return can reverse the previous outro. Start with a fresh selection.
      menuRevision++;
      escapeResume = false;
    }
    page = next;
    failure = "";
    void tick().then(() => {
      if (next !== page)
        return;
      main.focus({ preventScroll: true });
    });
  }

  function back(): void {
    if (page === "Settings")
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
        weather: light,
        match: { first, difficulty },
        block: true,
      };
    else if (drill === "Serve")
      session = {
        view: "serve",
        weather: light,
        serve: serve === "Two each" ? "alternate" : serve === "You" ? "player" : "bot",
        block,
      };
    else
      session = {
        view: drill === "Rally" ? "rally" : "machine",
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
    show("Playing");
  }

  function leave(): void {
    court?.freeze();
    entering = false;
    session = undefined;
    score = undefined;
    first = Math.random() < 0.5 ? "player" : "bot";
    show("Play");
  }

  function updateScore(next: Match | undefined): void {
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
    if (home || page === "Paused" || page === "Result")
      menu?.keys(event);
  }

  async function toggleFullscreen(): Promise<void> {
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

<main bind:this={main} class="design" tabindex="-1">
  {#if session}
    <div class={["court", { entering }]} out:fade={{ duration: reducedMotion() ? 0 : 320 }}>
      {#key gameId}
        <Court
          bind:this={court}
          {session}
          {settings}
          meter={settings.showFps ? meter : undefined}
          paused={page !== "Playing"}
          result={page === "Result"}
          onready={() => entering = false}
          onpause={pause}
          onscore={updateScore}
          onmanual={() => settings.automatic = false}
          unavailable={() => {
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
      still={page === "Settings"}
      weather={sky}
      unavailable={() => playable = false}
    />
  </div>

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
          <span class={{ serving: score.server === "bot" }}>Bot</span>
        {/if}
      </output>
    {/if}
    <div class="hint">
      <kbd>{fullscreen && !escapeLocked ? "Space" : "Esc"}</kbd> Pause
      {#if !fullscreen}<kbd>F</kbd> Fullscreen{/if}
    </div>
  {:else}
    <div class="menus" out:dismissSetup>
      <header>
        {#if home}
          <button
            class="profile glass"
            aria-label="Invite friends"
            title="Invitations unavailable"
            disabled
          >
            <div class="portrait"><img src={avatar} alt="" /></div>
            <span>You</span> <UserRoundPlus size={21} />
          </button>
        {:else if page !== "Paused" && page !== "Result"}
          <button class="back glass" onclick={back}>
            <ArrowLeft size={21} /><span>Back</span>
          </button>
        {/if}
        <div class="tools">
          {@render counter()}
          {#if page !== "Settings" && page !== "Paused" && page !== "Result"}
            <button class="glass square" aria-label="Settings" onclick={() => show("Settings")}>
              <Settings />
            </button>
          {/if}
          {@render fullButton()}
        </div>
      </header>

      {#key menuRevision}
        <section class={{ home }} aria-label={page} in:arrive={direction} out:depart={direction}>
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
          {#if home}
            <Menu bind:this={menu} label="Play" items={modes} initial={choice} />
          {:else if page === "Paused" || page === "Result"}
            {#if score}
              <output class="summary" aria-label="Match score">
                <span>{doubles ? "Blue" : "You"}</span><b>{score.player} – {score.bot}</b><span
                  >{doubles ? "Orange" : "Bot"}</span
                >
                <span class="difficulty">{score.difficulty}</span>
              </output>
            {/if}
            {#if page === "Result"}
              <Menu bind:this={menu} label="Result" items={again} />
            {:else}
              <Menu bind:this={menu} label="Pause" items={pauseOptions} />
            {/if}
          {:else}
            <div class="panel">
              <i class="glass surface"></i>
              {#if page === "Settings"}
                <label class="setting">
                  <strong
                    >Mouse sensitivity <output>{settings.sensitivity.toFixed(2)}×</output></strong
                  >
                  <input
                    aria-label="Mouse sensitivity"
                    type="range"
                    min="0.25"
                    max="3"
                    step="0.05"
                    bind:value={settings.sensitivity}
                    style:--fill={(settings.sensitivity - 0.25) / 2.75 * 100 + "%"}
                  />
                </label>
                <button
                  class="toggle"
                  role="switch"
                  aria-checked={settings.automatic}
                  onclick={() => settings.automatic = !settings.automatic}
                >
                  <span>Auto flip paddle</span><i></i>
                </button>
                <button
                  class="toggle"
                  role="switch"
                  aria-checked={settings.showFps}
                  onclick={() => settings.showFps = !settings.showFps}
                >
                  <span>Show FPS</span><i></i>
                </button>
                <div class="audio" role="group" aria-label="Audio">
                  <button
                    class="toggle"
                    role="switch"
                    aria-checked={!settings.muted && settings.volume > 0}
                    onclick={mute}
                  >
                    <span><Volume2 size={20} />Sound</span><i></i>
                  </button>
                  <label class="setting">
                    <strong>Volume <output>{settings.volume}%</output></strong>
                    <input
                      aria-label="Volume"
                      type="range"
                      min="0"
                      max="100"
                      bind:value={settings.volume}
                      oninput={() => settings.muted = false}
                      style:--fill={settings.volume + "%"}
                    />
                  </label>
                </div>
              {:else}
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
              {/if}
            </div>
          {/if}
        </section>
      {/key}
    </div>
  {/if}
  {#if failure || !playable}
    <p role="status">{failure || "WebGL 2 unavailable"}</p>
  {/if}
</main>
