<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Check from "@lucide/svelte/icons/check";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import ChevronUp from "@lucide/svelte/icons/chevron-up";
  import Cloud from "@lucide/svelte/icons/cloud";
  import CloudRain from "@lucide/svelte/icons/cloud-rain";
  import LockKeyhole from "@lucide/svelte/icons/lock-keyhole";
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
  import VolumeX from "@lucide/svelte/icons/volume-x";
  import { opposite, type Difficulty, type Match, type Side } from "@table-tennis/game";
  import { onMount, tick } from "svelte";

  import type { Weather } from "../rendering/court/weather";

  import avatar from "./avatar.svg";
  import Backdrop from "./Backdrop.svelte";
  import Court from "./Court.svelte";
  import { captureMenu, revealMenu } from "./motion";
  import { readPreferences, savePreferences, type Session } from "./session";
  import "./design.css";

  const modes: { name: Mode; icon: typeof UserRound }[] = [
    { name: "Singleplayer", icon: UserRound },
    { name: "Multiplayer", icon: UsersRound },
    { name: "Training", icon: Target },
  ];
  const skies = { Sunny: Sun, Cloudy: Cloud, Rain: CloudRain, Snow: Snowflake };
  const weatherOptions = { Random: Shuffle, ...skies };
  type Mode = "Singleplayer" | "Multiplayer" | "Training";
  type Page = "Play" | Mode | "Settings" | "Paused" | "Playing" | "Result";
  let page = $state<Page>("Play");
  let previous: Page = "Play";
  let choice = $state(0);
  let court = $state<Weather>("Sunny");
  let weather = $state<Weather | "Random">("Random");
  let weatherOpen = $state(false);
  let fullscreen = $state(!!document.fullscreenElement);
  let escapeLocked = $state(false);
  const keyboard = (navigator as Navigator
  & {
    keyboard?: { lock(keys: string[]): Promise<void>; unlock(): void };
  }).keyboard;
  const settings = $state(readPreferences());
  $effect(() => savePreferences(settings));
  let difficulty = $state<Difficulty>("Medium");
  let first = $state<Side>(Math.random() < 0.5 ? "player" : "bot");
  let drill = $state("Ball machine");
  let feed = $state("Centre");
  let serve = $state("Two each");
  let block = $state(true);
  let session = $state.raw<Session>();
  let score = $state.raw<Match>();
  let cue = $state("");
  let playable = $state(true);
  let failure = $state("");
  let main: HTMLElement;
  let venue = $state<HTMLButtonElement>();
  const home = $derived(page === "Play");
  const sky = $derived(home || weather === "Random" ? court : weather);
  const Sky = $derived(skies[sky]);
  const Full = $derived(fullscreen ? Minimize : Maximize);
  const Sound = $derived(settings.muted || settings.volume === 0 ? VolumeX : Volume2);

  onMount(() => revealMenu(main, undefined));

  function show(next: Page): void {
    if (page === next)
      return;
    const origin = captureMenu(main, home && next === "Settings");
    const returning = page === "Settings";
    if (next === "Settings")
      previous = page;
    weatherOpen = false;
    page = next;
    failure = "";
    void tick().then(() => {
      if (next !== page)
        return;
      main.focus({ preventScroll: true });
      revealMenu(main, origin, returning);
    });
  }

  function back(): void {
    if (weatherOpen) {
      weatherOpen = false;
      venue?.focus();
    } else if (page === "Settings")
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
      settings.volume = 65;
  }

  function select(index: number): void {
    const item = modes[index];
    if (!item || item.name === "Multiplayer")
      return;
    choice = index;
    show(item.name);
  }

  function start(): void {
    const list = Object.keys(skies) as Weather[];
    const light = weather === "Random"
      ? list[Math.floor(Math.random() * list.length)] ?? court
      : weather;
    if (page === "Singleplayer")
      session = { view: "match", weather: light, match: { first, difficulty }, block: true };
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
    session = undefined;
    score = undefined;
    cue = "";
    first = Math.random() < 0.5 ? "player" : "bot";
    show("Play");
  }

  function updateScore(next: Match | undefined, prompt: string): void {
    score = next;
    cue = prompt;
    if (next?.winner)
      show("Result");
  }

  function toggleWeather(): void {
    weatherOpen = !weatherOpen;
    if (weatherOpen)
      void tick().then(
        () =>
          main.querySelector<HTMLButtonElement>(".forecast [aria-pressed=true]")?.focus({
            preventScroll: true,
          }),
      );
  }

  function navigate(direction: number): void {
    const buttons = Array.from(
      main.querySelectorAll<HTMLButtonElement>(
        weatherOpen ? ".forecast button" : "nav button:enabled",
      ),
    );
    const active = buttons.findIndex(
      (b) => weatherOpen ? b === document.activeElement : b.classList.contains("primary"),
    );
    buttons[(active + direction + buttons.length) % buttons.length]?.focus();
  }

  function pause(denied = false): void {
    if (page !== "Playing")
      return;
    show("Paused");
    if (denied)
      failure = "Allow mouse control and select Resume to retry";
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
    if (
      event.code === "Space" && (page === "Playing" || !(event.target instanceof HTMLButtonElement))
    ) {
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
      if (home && fullscreen && !weatherOpen)
        void toggleFullscreen();
      else if (page !== "Paused" && page !== "Result")
        back();
      return;
    }
    if (page === "Playing" || page === "Paused")
      return playKey(event);
    if (home)
      homeKey(event);
  }

  function homeKey(event: KeyboardEvent): void {
    const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (direction) {
      event.preventDefault();
      navigate(direction);
    } else if (
      event.key === "Enter" &&
      !weatherOpen &&
      (!(event.target instanceof HTMLButtonElement) || event.target.closest("nav"))
    ) {
      event.preventDefault();
      select(choice);
    }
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
<svelte:window
  onkeydown={keys}
  onpointerdown={(event) => {
    if (weatherOpen && event.target instanceof Element && !event.target.closest(".location"))
      weatherOpen = false;
  }}
  onblur={() => pause()}
/>
<svelte:document onfullscreenchange={fullscreenChanged} />

{#snippet fullButton()}
  <button
    class="glass square"
    aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
    onclick={toggleFullscreen}
  >
    <Full />
  </button>
{/snippet}

{#snippet choices(label: string, items: string[], value: string, change: (next: string) => void)}
  <div class="setting">
    <strong>{label}</strong>
    <div
      class="segments"
      role="group"
      aria-label={label}
      style:--count={items.length}
      style:--index={items.indexOf(value)}
    >
      {#each items as item (item)}
        <button aria-pressed={value === item} onclick={() => change(item)}>
          <span>{item}</span>
        </button>
      {/each}
    </div>
  </div>
{/snippet}

<main bind:this={main} class="design" tabindex="-1">
  {#if session}
    <Court
      {session}
      {settings}
      paused={page !== "Playing"}
      onpause={pause}
      onscore={updateScore}
      onmanual={() => settings.automatic = false}
      unavailable={() => {
        leave();
        failure = "WebGL 2 unavailable";
      }}
    />
  {:else}
    <Backdrop weather={sky} unavailable={() => playable = false} />
  {/if}

  {#if page === "Playing"}
    {#if cue}
      <output class="score glass" aria-label="Score and serve">
        {#if score}<b>You {score.player} – {score.bot} Bot</b>{/if} <span>{cue}</span>
      </output>
    {/if}
    <div class="hint">
      <kbd>{fullscreen && !escapeLocked ? "Space" : "Esc"}</kbd> Pause
      {#if !fullscreen}<kbd>F</kbd> Fullscreen{/if}
    </div>
  {:else}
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
        <button class="back glass" onclick={back}><ArrowLeft size={21} /><span>Back</span></button>
      {/if}
      <div class="tools">
        {#if home}
          <button
            class="glass square"
            aria-label={settings.muted || !settings.volume ? "Unmute" : "Mute"}
            onclick={mute}
          >
            <Sound />
          </button>
        {/if}
        {#if page !== "Settings" && page !== "Paused" && page !== "Result"}
          <button class="glass square" aria-label="Settings" onclick={() => show("Settings")}>
            <Settings />
          </button>
        {/if}
        {@render fullButton()}
      </div>
    </header>

    {#key page}
      <section class={{ home }} aria-label={page}>
        <h1>
          {page === "Result" ? score?.winner === "player" ? "You win" : "Bot wins" : page}{#if home}<i
            aria-hidden="true"
          ></i>{/if}
        </h1>
        {#if home}
          <nav aria-label="Play">
            {#each modes as item, i (item.name)}
              <button
                class={["row", { primary: choice === i }]}
                disabled={item.name === "Multiplayer"}
                onpointermove={() => {
                  if (item.name !== "Multiplayer")
                    choice = i;
                }}
                onfocus={() => choice = i}
                onclick={() => select(i)}
              >
                <i class="glass surface"></i> <item.icon size={28} /><span>{item.name}</span>
                {#if item.name === "Multiplayer"}
                  <LockKeyhole size={21} />
                {:else if choice === i}
                  <ArrowRight size={25} />
                {:else}
                  <ChevronRight size={24} />
                {/if}
              </button>
            {/each}
          </nav>
        {:else if page === "Paused" || page === "Result"}
          {#if score}
            <output class="summary" aria-label="Match score"
              >You <b>{score.player} – {score.bot}</b> Bot · {score.difficulty}</output
            >
          {/if}
          <nav aria-label={page === "Result" ? "Result" : "Pause"}>
            {#if page === "Result"}
              <button class="glass row primary" onclick={restart}>
                <RotateCcw /><span>Rematch</span><ArrowRight />
              </button>
            {:else}
              <button class="glass row primary" onclick={back}>
                <Play /><span>Resume</span><kbd>Space</kbd>
              </button>
              <button class="row" onclick={() => show("Settings")}>
                <i class="glass surface"></i> <Settings /><span>Settings</span><ChevronRight />
              </button>
              {#if !score}
                <button class="glass row" onclick={restart}>
                  <RotateCcw /><span>Restart</span>
                </button>
              {/if}
            {/if}
            <button class="glass row" onclick={leave}><ArrowLeft /><span>Main menu</span></button>
          </nav>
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
                aria-checked={!settings.muted && settings.volume > 0}
                onclick={mute}
              >
                <span>Sound</span><i></i>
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
              <button class="glass primary row" onclick={back}><Check /><span>Done</span></button>
            {:else}
              {#if page === "Training"}
                {@render choices("Drill", ["Ball machine", "Rally", "Serve"], drill, (v) => drill = v)}
                <div class="drill-options" inert={drill === "Rally"}>
                  <div>
                    {#if drill === "Serve"}
                      {@render choices("Server", ["Two each", "You", "Bot"], serve, (v) => serve = v)}
                    {:else}
                      {@render choices("Feed", ["Centre", "Alternate"], feed, (v) => feed = v)}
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
                <div class="setting">
                  <strong
                    >Format
                    <button
                      class="server"
                      aria-label="Change first server"
                      onclick={() => first = opposite(first)}
                    >
                      {first === "player" ? "You serve" : "Bot serves"} <Shuffle size={16} />
                    </button>
                  </strong>
                  <div
                    class="segments"
                    role="group"
                    aria-label="Format"
                    style="--count:2;--index:0"
                  >
                    <button aria-pressed="true"><span>1v1</span></button>
                    <button disabled><span>2v2</span><LockKeyhole size={16} /></button>
                  </div>
                </div>
                {@render choices(
                  "Difficulty",
                  ["Easy", "Medium", "Hard"],
                  difficulty,
                  (v) => difficulty = v as Difficulty,
                )}
              {/if}
              <div class="setting">
                <strong>Weather <output>{weather}</output></strong>
                <div
                  class="segments"
                  role="group"
                  aria-label="Weather"
                  style:--count={Object.keys(weatherOptions).length}
                  style:--index={Object.keys(weatherOptions).indexOf(weather)}
                >
                  {#each Object.entries(weatherOptions) as [name,Icon] (name)}
                    <button
                      aria-pressed={name === weather}
                      aria-label={name}
                      title={name}
                      onclick={() => weather = name as typeof weather}
                    >
                      <Icon />
                    </button>
                  {/each}
                </div>
              </div>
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
    {#if home}
      <footer>
        <div class="location">
          {#if weatherOpen}
            <div class="glass forecast">
              {#each Object.entries(skies) as [name,Icon] (name)}
                <button
                  aria-pressed={name === court}
                  onclick={() => {
                    court = name as Weather;
                    back();
                  }}
                >
                  <Icon size={21} /><span>{name}</span>
                  {#if name === court}
                    <Check size={18} />
                  {/if}
                </button>
              {/each}
            </div>
          {/if}
          <button
            class="glass venue"
            bind:this={venue}
            aria-expanded={weatherOpen}
            onclick={toggleWeather}
          >
            <Sky size={24} /><span>Lakeside Hall</span><ChevronUp size={18} />
          </button>
        </div>
      </footer>
    {/if}
  {/if}
  {#if failure || !playable}
    <p role="status">{failure || "WebGL 2 unavailable"}</p>
  {/if}
</main>
