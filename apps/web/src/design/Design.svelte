<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Check from "@lucide/svelte/icons/check";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import ChevronUp from "@lucide/svelte/icons/chevron-up";
  import Cloud from "@lucide/svelte/icons/cloud";
  import CloudRain from "@lucide/svelte/icons/cloud-rain";
  import Maximize from "@lucide/svelte/icons/maximize";
  import Minimize from "@lucide/svelte/icons/minimize";
  import Play from "@lucide/svelte/icons/play";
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
  import { tick } from "svelte";

  import type { Weather } from "../rendering/court/weather";

  import avatar from "./avatar.svg";
  import Backdrop from "./Backdrop.svelte";
  import { captureMenu, revealMenu } from "./motion";
  import Preview from "./Preview.svelte";
  import "./design.css";

  const modes: { name: Mode; icon: typeof UserRound }[] = [
    { name: "Singleplayer", icon: UserRound },
    { name: "Multiplayer", icon: UsersRound },
    { name: "Training", icon: Target },
  ];
  const skies = { Sunny: Sun, Cloudy: Cloud, Rain: CloudRain, Snow: Snowflake };
  const weatherOptions = { Random: Shuffle, ...skies };
  const friends = ["Jamie", "Noah", "Sam"];
  type Mode = "Singleplayer" | "Multiplayer" | "Training";
  type Page = "Play" | Mode | "Settings" | "Friends" | "Paused" | "Preview";
  let page = $state<Page>("Play");
  const history: Page[] = [];
  let mode = $state<Mode>("Singleplayer");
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
  let muted = $state(false);
  let volume = $state(65);
  let sensitivity = $state(1);
  let automatic = $state(true);
  let format = $state("1v1");
  let difficulty = $state("Medium");
  let drill = $state("Ball machine");
  let invited = $state<string[]>([]);
  let preview = $state<Weather>();
  let failure = $state("");
  let main: HTMLElement;
  let venue = $state<HTMLButtonElement>();
  const home = $derived(page === "Play");
  const sky = $derived(home || weather === "Random" ? court : weather);
  const Sky = $derived(skies[sky]);
  const Full = $derived(fullscreen ? Minimize : Maximize);
  const Sound = $derived(muted || volume === 0 ? VolumeX : Volume2);

  function show(next: Page, remember = true): void {
    if (page === next)
      return;
    const origin = captureMenu(main);
    if (remember && (next === "Settings" || next === "Friends"))
      history.push(page);
    if (next === "Play" || next === "Multiplayer")
      history.length = 0;
    weatherOpen = false;
    page = next;
    failure = "";
    void tick().then(() => {
      if (next !== page)
        return;
      main.focus({ preventScroll: true });
      revealMenu(main, origin);
    });
  }

  function back(): void {
    if (weatherOpen) {
      weatherOpen = false;
      venue?.focus();
    } else if (page === "Settings" || page === "Friends")
      show(history.pop() ?? "Play", false);
    else if (page === "Preview")
      show("Paused");
    else if (page === "Paused")
      show("Preview");
    else
      show("Play");
  }

  function mute(): void {
    muted = !(muted || volume === 0);
    if (!volume)
      volume = 65;
  }

  function select(index: number): void {
    const item = modes[index];
    if (!item)
      return;
    choice = index;
    mode = item.name;
    show(mode);
  }

  function start(): void {
    const list = Object.keys(skies) as Weather[];
    preview = weather === "Random"
      ? list[Math.floor(Math.random() * list.length)] ?? court
      : weather;
    show("Preview");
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
      main.querySelectorAll<HTMLButtonElement>(weatherOpen ? ".forecast button" : "nav button"),
    );
    const active = weatherOpen ? buttons.findIndex((b) => b === document.activeElement) : choice;
    buttons[(active + direction + buttons.length) % buttons.length]?.focus();
  }

  function pause(denied = false): void {
    if (page !== "Preview")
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
    if (event.code === "KeyF" && !event.repeat)
      void toggleFullscreen();
    if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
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
      else if (page !== "Paused")
        back();
      return;
    }
    if (page === "Preview" || page === "Paused")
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
  <title>Menu preview · Table Tennis</title>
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
  {#if preview}
    <Preview
      weather={preview}
      view={mode !== "Training" || drill === "Rally" ? "rally" : drill === "Serve" ? "serve" : "machine"}
      paused={page !== "Preview"}
      {sensitivity}
      {automatic}
      onmanual={() => automatic = false}
      onpause={pause}
      volume={muted ? 0 : volume}
    />
  {:else}
    <Backdrop weather={sky} />
  {/if}

  {#if page === "Preview"}
    <div class="hint">
      <kbd>{fullscreen && !escapeLocked ? "Space" : "Esc"}</kbd> Pause
      {#if !fullscreen}<kbd>F</kbd> Fullscreen{/if}
    </div>
  {:else}
    <header>
      {#if home}
        <button class="profile glass" aria-label="Friends" onclick={() => show("Friends")}>
          <div class="portrait"><img src={avatar} alt="" /></div>
          <span>Alex</span> <UserRoundPlus size={21} />
        </button>
      {:else if page !== "Paused"}
        <button class="back glass" onclick={back}><ArrowLeft size={21} /><span>Back</span></button>
      {/if}
      <div class="tools">
        {#if home}
          <button
            class="glass square"
            aria-label={muted || !volume ? "Unmute" : "Mute"}
            onclick={mute}
          >
            <Sound />
          </button>
        {/if}
        {#if page !== "Settings" && page !== "Paused"}
          <button class="glass square" aria-label="Settings" onclick={() => show("Settings")}>
            <Settings />
          </button>
        {/if}
        {@render fullButton()}
      </div>
    </header>

    {#key page}
      <section class={{ home }} aria-label={page}>
        <h1>{page}{#if home}<i aria-hidden="true"></i>{/if}</h1>
        {#if home}
          <nav aria-label="Play">
            {#each modes as item, i (item.name)}
              <button
                class={["row", { primary: choice === i }]}
                onpointermove={() => choice = i}
                onfocus={() => choice = i}
                onclick={() => select(i)}
              >
                <i class="glass surface"></i> <item.icon size={28} /><span>{item.name}</span>
                {#if choice === i}
                  <ArrowRight size={25} />
                {:else}
                  <ChevronRight size={24} />
                {/if}
              </button>
            {/each}
          </nav>
        {:else if page === "Paused"}
          <nav aria-label="Pause">
            <button class="glass row primary" onclick={back}>
              <Play /><span>Resume</span><kbd>Space</kbd>
            </button>
            <button class="row" onclick={() => show("Settings")}>
              <i class="glass surface"></i> <Settings /><span>Settings</span><ChevronRight />
            </button>
            <button
              class="glass row"
              onclick={() => {
                preview = undefined;
                show("Play");
              }}
            >
              <ArrowLeft /><span>Main menu</span>
            </button>
          </nav>
        {:else}
          <div class="panel">
            <i class="glass surface"></i>
            {#if page === "Settings"}
              <label class="setting">
                <strong>Mouse sensitivity <output>{sensitivity.toFixed(2)}×</output></strong>
                <input
                  aria-label="Mouse sensitivity"
                  type="range"
                  min="0.25"
                  max="3"
                  step="0.05"
                  bind:value={sensitivity}
                  style:--fill={(sensitivity - 0.25) / 2.75 * 100 + "%"}
                />
              </label>
              <button
                class="toggle"
                role="switch"
                aria-checked={automatic}
                onclick={() => automatic = !automatic}
              >
                <span>Auto flip paddle</span><i></i>
              </button>
              <button
                class="toggle"
                role="switch"
                aria-checked={!muted && volume > 0}
                onclick={mute}
              >
                <span>Sound</span><i></i>
              </button>
              <label class="setting">
                <strong>Volume <output>{volume}%</output></strong>
                <input
                  aria-label="Volume"
                  type="range"
                  min="0"
                  max="100"
                  bind:value={volume}
                  oninput={() => muted = false}
                  style:--fill={volume + "%"}
                />
              </label>
              <button class="glass primary row" onclick={back}><Check /><span>Done</span></button>
            {:else if page === "Friends"}
              <strong>Invite to play</strong>
              {#each friends as name (name)}
                <button
                  class="friend"
                  aria-pressed={invited.includes(name)}
                  onclick={() =>
                    invited = invited.includes(name)
                      ? invited.filter((n) => n !== name)
                      : [...invited, name]}
                >
                  <b>{name[0]}</b><span>{name}</span>
                  {#if invited.includes(name)}
                    <Check />
                  {:else}
                    <UserRoundPlus />
                  {/if}
                </button>
              {/each}
              <small>Preview only · No invites are sent</small>
              <button
                class="glass primary row"
                onclick={() => {
                  mode = "Multiplayer";
                  choice = 1;
                  if (invited.length > 1)
                    format = "2v2";
                  show(mode);
                }}
              >
                <span>Multiplayer</span><ArrowRight />
              </button>
            {:else}
              {#if page === "Training"}
                {@render choices("Drill", ["Ball machine", "Rally", "Serve"], drill, (v) => drill = v)}
              {:else}
                {@render choices("Format", ["1v1", "2v2"], format, (v) => format = v)}
                {#if page === "Singleplayer"}
                  {@render choices(
                    "Difficulty",
                    ["Easy", "Medium", "Hard"],
                    difficulty,
                    (v) => difficulty = v,
                  )}
                {:else}
                  <button class="friend" onclick={() => show("Friends")}>
                    <UserRoundPlus /><span
                      >{invited.length ? invited.join(", ") : "Invite friends"}</span
                    ><ChevronRight />
                  </button>
                {/if}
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
              <button class="glass primary row" onclick={start}>
                <Play /><span>Preview court</span><ArrowRight />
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
  {#if failure}
    <p role="status">{failure}</p>
  {/if}
</main>
