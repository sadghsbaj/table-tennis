<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Download from "@lucide/svelte/icons/download";
  import Gamepad2 from "@lucide/svelte/icons/gamepad-2";
  import Music from "@lucide/svelte/icons/music";
  import Volume2 from "@lucide/svelte/icons/volume-2";
  import VolumeX from "@lucide/svelte/icons/volume-x";
  import Wifi from "@lucide/svelte/icons/wifi";

  import { tracks } from "../audio/music";
  import type { NetworkReport } from "../online/diagnostics";

  import type { Preferences } from "./session";

  let { settings = $bindable(), mute, report }: {
    settings: Preferences;
    mute: () => void;
    report?: NetworkReport;
  } = $props();

  let credits = $state(false);
  const audible = $derived(!settings.muted && settings.volume > 0);
  const sliders = [
    { key: "volume", label: "Master" },
    { key: "gameVolume", label: "Game sounds" },
    { key: "uiVolume", label: "UI sounds" },
    { key: "musicVolume", label: "Music" },
  ] as const;
</script>

<div class="preferences">
  <div class="panel">
    <i class="glass surface"></i> <strong class="group-name"><Gamepad2 size={22} /> Game</strong>
    <label class="setting">
      <strong>Mouse sensitivity <output>{settings.sensitivity.toFixed(2)}×</output></strong>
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
    <div class="network-options" role="group" aria-label="Multiplayer">
      <strong class="group-name"><Wifi size={21} /> Multiplayer</strong>
      <button
        class="toggle"
        role="switch"
        aria-label="Network stats"
        aria-checked={settings.showNetwork}
        onclick={() => settings.showNetwork = !settings.showNetwork}
      >
        <span>Network stats <kbd>F2</kbd></span><i></i>
      </button>
      <button
        class="toggle"
        role="switch"
        aria-label="Record network stats"
        aria-checked={settings.recordNetwork}
        onclick={() => settings.recordNetwork = !settings.recordNetwork}
      >
        <span>Record network stats</span><i></i>
      </button>
      {#if report}
        <button class="download" data-cue="click" onclick={report.download.bind(report)}>
          <Download size={17} /> Download report
        </button>
      {:else}
        <small>Local only · Clears on reload</small>
      {/if}
    </div>
  </div>
  <div class="panel">
    <i class="glass surface"></i>
    <div class="audio" role="group" aria-label="Audio">
      <button class="toggle" role="switch" aria-checked={audible} onclick={mute}>
        <span class="group-name">
          {#if audible}
            <Volume2 size={22} />
          {:else}
            <VolumeX size={22} />
          {/if}
          Sound
        </span><i></i>
      </button>
      <div class="mix">
        <div inert={credits}>
          {#each sliders as slider (slider.key)}
            <label class="setting">
              <strong>{slider.label} <output>{settings[slider.key]}%</output></strong>
              <input
                aria-label={slider.label}
                type="range"
                min="0"
                max="100"
                bind:value={settings[slider.key]}
                oninput={() => {
                  if (slider.key === "volume")
                    settings.muted = false;
                }}
                style:--fill={settings[slider.key] + "%"}
              />
            </label>
          {/each}
        </div>
        <div class="attribution" inert={!credits}>
          <div>
            <strong
              >HoliznaCC0
              <a
                href="https://creativecommons.org/publicdomain/zero/1.0/"
                target="_blank"
                rel="noreferrer"
                >CC0 1.0</a
              ></strong
            >
            <a
              href="https://holiznacc0.bandcamp.com/track/blue-skies"
              target="_blank"
              rel="noreferrer"
              >{tracks.blue.title}</a
            >
            <a
              href="https://holiznacc0.bandcamp.com/track/first-snow"
              target="_blank"
              rel="noreferrer"
              >{tracks.snow.title}</a
            >
          </div>
          <div>
            <strong
              >Kevin MacLeod
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                target="_blank"
                rel="noreferrer"
                >CC BY 4.0</a
              ></strong
            >
            <a
              href="https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1600048"
              target="_blank"
              rel="noreferrer"
              >{tracks.wave.title}</a
            >
            <a
              href="https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1700077"
              target="_blank"
              rel="noreferrer"
              >{tracks.groove.title}</a
            >
          </div>
          <small>Levels normalized. Fades and filters applied in game.</small>
        </div>
      </div>
      <button
        class="credits"
        data-cue={credits ? "back" : "click"}
        aria-expanded={credits}
        onclick={() => credits = !credits}
      >
        {#if credits}
          <ArrowLeft size={17} /> Volume controls
        {:else}
          <Music size={17} /> Music credits <ArrowRight size={17} />
        {/if}
      </button>
    </div>
  </div>
</div>

<style>
  .preferences {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(16px, 1.8vw, 32px);
    align-items: start;
  }

  .preferences .panel {
    --gap: clamp(14px, 2.1vh, 24px);
    min-width: 0;
    padding: 1.35em;
  }

  .preferences .group-name {
    display: flex;
    gap: .55em;
    justify-content: start;
    align-items: center;
    min-height: 2em;
    font-size: 1.1em;
    font-weight: 600;
  }

  .audio, .mix > div {
    display: grid;
    gap: var(--gap);
  }

  .network-options {
    display: grid;
    gap: calc(var(--gap) * .68);
  }

  .network-options kbd {
    display: inline-grid;
    margin-left: .35em;
    color: #d7e5f3;
    font-size: .79em;
    font-weight: 600;
  }

  .network-options small, .network-options .download {
    display: flex;
    align-items: center;
    justify-self: start;
    min-height: 2em;
    color: #cadcf1;
    font-size: .88em;
  }

  .network-options .download:hover {
    color: white;
  }

  .mix {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .mix > div {
    grid-area: 1 / 1;
    transition: opacity .16s, transform .26s var(--ease);
  }

  .mix > div[inert] {
    opacity: 0;
    transform: translateX(-10px);
  }

  .mix .attribution[inert] {
    transform: translateX(10px);
  }

  .attribution {
    align-content: center;
  }

  .attribution div {
    display: grid;
    gap: .4em;
  }

  .attribution small, .attribution a {
    color: #cadcf1;
    font-size: .88em;
  }

  .attribution a {
    width: fit-content;
    text-decoration: none;
  }

  .attribution a:is(:hover, :focus-visible) {
    color: white;
    text-decoration: underline;
  }

  .audio button.credits {
    justify-self: start;
    min-height: 2em;
    color: #cadcf1;
    font-size: .88em;
  }

  .audio .credits:hover {
    color: white;
  }

  .credits :global(svg) {
    transition: transform .22s var(--ease);
  }

  .credits:hover :global(svg:last-child) {
    transform: translateX(.2em);
  }

  .credits[aria-expanded=true]:hover :global(svg) {
    transform: translateX(-.2em);
  }

  @media (max-width: 740px) {
    .preferences {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-height: 690px) {
    .preferences .panel {
      --gap: 10px;
      padding: 1em;
    }
    .setting {
      gap: .28em;
    }
  }
</style>
