<script lang="ts">
  import { launchLimits, type FlightPreview, type Launch } from "./rendering/court/flight";

  let { flight }: { flight: FlightPreview } = $props();
  let shot = $state(true);
  let angle = $state(20);
  let speed = $state(4.5);
  let height = $state(0.6);
  let playing = $state(true);
  let rate = $state(0.25);
  let time = $state(0);
  let duration = $state(0);

  $effect(() => {
    const launch: Launch = shot ? { kind: "shot", speed, angle } : { kind: "drop", height };
    duration = flight.launch(launch, (seconds) => time = seconds);
  });

  $effect(() => {
    flight.playing = playing;
    flight.rate = rate;
  });
</script>

<section aria-label="Ball flight">
  <div class="settings">
    <div class="switch">
      <button aria-pressed={shot} onclick={() => shot = true}>Shot</button>
      <button aria-pressed={!shot} onclick={() => shot = false}>Drop</button>
    </div>
    {#if shot}
      <label>
        Speed <strong>{speed.toFixed(1)} m/s</strong>
        <input type="range" aria-label="Speed" {...launchLimits.speed} bind:value={speed} />
      </label>
      <label>
        Angle <strong>{angle}°</strong>
        <input type="range" aria-label="Angle" {...launchLimits.angle} bind:value={angle} />
      </label>
    {:else}
      <label>
        Drop height <strong>{height.toFixed(2)} m</strong>
        <input type="range" aria-label="Drop height" {...launchLimits.height} bind:value={height} />
      </label>
    {/if}
  </div>
  <div class="playback">
    <button class="play" aria-label={playing ? "Pause" : "Play"} onclick={() => playing = !playing}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={playing ? "M5 4h5v16H5zM14 4h5v16h-5z" : "M6 3l15 9-15 9z"} />
      </svg>
    </button>
    <input
      type="range"
      aria-label="Flight time"
      min="0"
      max={duration}
      step="any"
      value={time}
      oninput={(event) => {
        playing = false;
        flight.seek(event.currentTarget.valueAsNumber);
      }}
    />
    <span>{time.toFixed(3)} / {duration.toFixed(3)} s</span>
    <select aria-label="Playback speed" bind:value={rate}>
      <option value={0.25}>0.25×</option>
      <option value={0.5}>0.5×</option>
      <option value={1}>1×</option>
    </select>
  </div>
</section>

<style>
  section {
    position: absolute;
    bottom: var(--edge);
    box-sizing: border-box;
    width: min(36rem, 100% - 2 * var(--edge));
    padding: 1rem 1.25rem;
    border: 1px solid #ffffff42;
    border-radius: 1.6rem;
    box-shadow: 0 8px 26px #14213529;
    color: #fff;
    background: #12263deb;
    font-size: 0.83rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    backdrop-filter: blur(18px);
  }

  .settings, .playback, .switch, button {
    display: flex;
    gap: 1rem;
    align-items: center;
  }

  .switch {
    gap: 0;
    padding: 0.2rem;
    border-radius: 2rem;
    background: #031b30a8;
  }

  button, select {
    justify-content: center;
    height: 2rem;
    padding: 0 0.85rem;
    border: none;
    border-radius: 2rem;
    color: inherit;
    background: transparent;
    font: inherit;
    cursor: pointer;
  }

  button:hover, select {
    background: #ffffff21;
  }

  button[aria-pressed=true] {
    color: #162d49;
    background: white;
  }

  label {
    display: grid;
    flex: 1;
    grid-template-columns: 1fr auto;
    gap: 0.25rem;
    min-width: 0;
    color: #cad9e8;
  }

  strong {
    color: white;
  }

  input {
    grid-column: 1 / -1;
    width: 100%;
    min-width: 0;
    margin: 0;
    accent-color: #ff9555;
    cursor: pointer;
  }

  .playback {
    margin-top: 0.9rem;
    padding-top: 0.85rem;
    border-top: 1px solid #ffffff26;
    white-space: nowrap;
  }

  .play {
    flex-shrink: 0;
    width: 2.25rem;
    height: 2.25rem;
    padding: 0;
    background: #ff9555;
  }

  .play:hover {
    background: #ffaf7c;
  }

  svg {
    width: 1.2rem;
    fill: #162d49;
  }

  select {
    padding: 0 0.5rem;
    color-scheme: dark;
  }

  @media (max-width: 34rem), (max-height: 32rem) {
    section {
      padding: 0.65rem 0.8rem;
      font-size: 0.73rem;
    }

    .settings, .playback {
      gap: 0.55rem;
    }

    .playback {
      margin-top: 0.55rem;
      padding-top: 0.55rem;
    }

    .switch button {
      padding: 0 0.5rem;
    }
  }

  @media (max-width: 23rem) {
    label:first-of-type {
      flex: 1.4;
    }

    .switch button {
      padding: 0 0.35rem;
    }
  }
</style>
