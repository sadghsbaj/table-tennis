<script lang="ts">
  import { launchLimits, traceFlight, type Launch } from "./rendering/court/trajectory";
  import type { FlightPreview } from "./rendering/court/flight";

  let { flight }: { flight: FlightPreview } = $props();
  let shot = $state(true);
  let angle = $state(20);
  let speed = $state(4.5);
  let height = $state(0.6);
  let air = $state(true);
  let topspin = $state(30);
  let sidespin = $state(0);
  let compare = $state("flat");
  let playing = $state(true);
  let rate = $state(0.25);
  let time = $state(0);
  const launch = $derived<Launch>(
    shot
      ? { kind: "shot", speed, angle, topspin: air ? topspin : 0, sidespin: air ? sidespin : 0 }
      : { kind: "drop", height },
  );
  const path = $derived(traceFlight(launch, air ? "air" : "gravity"));
  const duration = $derived(path.duration);
  const reference = $derived.by(() => {
    if (!air)
      return;
    if (launch.kind === "drop" || compare === "gravity")
      return traceFlight(launch, "gravity");
    if (compare === "off")
      return;
    return traceFlight({ ...launch, topspin: 0, sidespin: 0 }, "air");
  });
  const result = $derived.by(() => {
    if (path.net)
      return "Net";
    if (!reference)
      return "";
    if (reference.net)
      return "Clears net";
    if (!shot)
      return "+" + Math.round(1000 * (path.duration - reference.duration)) + " ms";
    const cm = Math.round(path.end.distanceTo(reference.end) * 100);
    return cm === 0 ? "Same spot" : cm + " cm apart";
  });

  $effect(() => {
    flight.launch(path, (seconds) => time = seconds);
  });

  $effect(() => {
    const same = compare === "flat" && topspin === 0 && sidespin === 0;
    flight.compare(shot && !same ? reference : undefined);
  });

  $effect(() => {
    flight.playing = playing;
    flight.rate = rate;
  });
</script>

<section aria-label="Ball flight">
  <div class="options">
    <div class="switch">
      <button aria-pressed={shot} onclick={() => shot = true}>Shot</button>
      <button aria-pressed={!shot} onclick={() => shot = false}>Drop</button>
    </div>
    <button class="air" aria-pressed={air} onclick={() => air = !air}><span></span> Air</button>
    {#if air}
      {#if shot}
        <button
          class="clear"
          disabled={!topspin && !sidespin}
          onclick={() => {
            topspin = 0;
            sidespin = 0;
          }}
        >
          Clear spin
        </button>
      {/if}
      <div class="compare">
        <strong class={{ net: path.net }}>{result}</strong>
        {#if shot}
          <select aria-label="Reference path" bind:value={compare}>
            <option value="flat">vs No spin</option>
            <option value="gravity">vs Gravity</option>
            <option value="off">Compare off</option>
          </select>
        {:else if reference}
          <span>vs Gravity</span>
        {/if}
      </div>
    {:else}
      <span class="baseline">Gravity only</span>
    {/if}
  </div>
  <div class="settings">
    {#if shot}
      <label>
        Speed <strong>{speed.toFixed(1)} m/s</strong>
        <input type="range" aria-label="Speed" {...launchLimits.speed} bind:value={speed} />
      </label>
      <label>
        Angle <strong>{angle}°</strong>
        <input type="range" aria-label="Angle" {...launchLimits.angle} bind:value={angle} />
      </label>
      {#if air}
        <label>
          {topspin < 0 ? "Backspin" : "Topspin"} <strong>{Math.abs(topspin)} rps</strong>
          <input
            type="range"
            class="spin"
            style:--value={50 + 50 * topspin / launchLimits.spin.max + "%"}
            aria-label="Topspin or backspin"
            aria-valuetext={Math.abs(topspin) + (topspin < 0 ? " rps backspin" : " rps topspin")}
            {...launchLimits.spin}
            bind:value={topspin}
          />
        </label>
        <label>
          {sidespin === 0 ? "Sidespin" : sidespin < 0 ? "Left spin" : "Right spin"}
          <strong>{Math.abs(sidespin)} rps</strong>
          <input
            type="range"
            class="spin"
            style:--value={50 + 50 * sidespin / launchLimits.spin.max + "%"}
            aria-label="Sidespin"
            aria-valuetext={Math.abs(sidespin) + (sidespin < 0 ? " rps left" : " rps right")}
            {...launchLimits.spin}
            bind:value={sidespin}
          />
        </label>
      {/if}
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
      <option value={0.1}>0.1×</option>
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
    width: min(42rem, 100% - 2 * var(--edge));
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

  .options, .settings, .playback, .switch, button, .compare {
    display: flex;
    gap: 1rem;
    align-items: center;
  }

  .options, .compare, .air {
    gap: 0.6rem;
  }

  .options {
    margin-bottom: 0.9rem;
  }

  .air, .clear {
    background: #ffffff13;
  }

  .air span {
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 50%;
    background: #8793a1;
  }

  .air[aria-pressed=true] span {
    background: #079b87;
  }

  .clear:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .compare, .baseline {
    margin-left: auto;
  }

  .compare select, .compare span {
    color: #4effe3;
  }

  .net {
    color: #ff9555;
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

  /* A spin slider fills outwards from zero in either direction. */
  .spin {
    --low: min(50%, var(--value));
    --high: max(50%, var(--value));
    height: 1rem;
    background:
      linear-gradient(#fff, #fff) center / 2px 0.8rem no-repeat,
      linear-gradient(
        to right,
        #526276 var(--low),
        #ff9555 var(--low) var(--high),
        #526276 var(--high)
      ) center / 100% 0.38rem no-repeat;
    appearance: none;
  }

  .spin::-webkit-slider-thumb {
    width: 1rem;
    height: 1rem;
    border-radius: 50%;
    background: #ff9555;
    appearance: none;
  }

  .spin::-moz-range-thumb {
    width: 1rem;
    height: 1rem;
    border: 0;
    border-radius: 50%;
    background: #ff9555;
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

  @media (max-width: 41rem), (max-height: 32rem) {
    section {
      padding: 0.65rem 0.8rem;
      font-size: 0.73rem;
    }

    .settings, .playback {
      gap: 0.55rem;
    }

    .options {
      margin-bottom: 0.55rem;
    }

    .playback {
      margin-top: 0.55rem;
      padding-top: 0.55rem;
    }

    .switch button, .clear, .air {
      padding: 0 0.5rem;
    }
  }

  @media (max-width: 34rem), (max-height: 480px) {
    .options, .settings {
      flex-wrap: wrap;
    }

    label {
      flex-basis: 45%;
    }

    .compare {
      flex-grow: 1;
      justify-content: flex-end;
    }
  }

  @media (min-width: 500px) and (max-height: 480px) {
    section {
      right: 0.7rem;
      bottom: 0.5rem;
      width: 17rem;
      padding: 0.5rem 0.7rem;
    }

    .options, .settings, .playback {
      gap: 0.35rem;
    }

    .options {
      margin-bottom: 0.35rem;
    }

    .playback {
      margin-top: 0.35rem;
      padding-top: 0.35rem;
    }
  }

  @media (max-width: 23rem) {
    .switch button {
      padding: 0 0.35rem;
    }
  }
</style>
