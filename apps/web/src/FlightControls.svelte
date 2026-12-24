<script lang="ts">
  import type { BallState } from "@table-tennis/game";

  import { shotResult, shots } from "./rendering/court/shots";
  import { launchLimits, traceFlight, type Launch } from "./rendering/court/trajectory";
  import type { FlightPreview } from "./rendering/court/flight";

  let { flight }: { flight: FlightPreview } = $props();
  let shot = $state(true);
  let preset = $state(0);
  let angle = $state(20);
  let speed = $state(4.5);
  let height = $state(0.3);
  let air = $state(true);
  let bounce = $state(true);
  let topspin = $state(30);
  let sidespin = $state(0);
  let compare = $state("flat");
  let playing = $state(true);
  let rate = $state(0.25);
  let time = $state(0);
  const launch = $derived<Launch>(
    shot
      ? {
        kind: "shot",
        origin: shots.at(preset)?.launch.origin,
        speed,
        angle,
        topspin: air ? topspin : 0,
        sidespin: air ? sidespin : 0,
      }
      : { kind: "drop", height },
  );
  const path = $derived(traceFlight(launch, air ? "air" : "gravity", bounce));
  const impact = $derived(path.impact);
  const outcome = $derived(shotResult(path));
  const duration = $derived(path.duration);
  const reference = $derived.by(() => {
    if (!air)
      return;
    if (launch.kind === "drop" || compare === "gravity")
      return traceFlight(launch, "gravity", bounce);
    if (compare === "off")
      return;
    return traceFlight({ ...launch, topspin: 0, sidespin: 0 }, "air", bounce);
  });
  const result = $derived.by(() => {
    if (shot && outcome !== "In")
      return outcome;
    if (!reference)
      return shot ? outcome : "";
    if (!impact || !reference.impact || reference.net)
      return outcome;
    if (!shot)
      return "+" + Math.round(1000 * (impact.time - reference.impact.time)) + " ms";
    const cm = Math.round(impact.position.distanceTo(reference.impact.position) * 100);
    return cm === 0 ? "Same spot" : cm + " cm apart";
  });
  const peak = $derived.by(() => {
    if (!impact || shot || !bounce)
      return;
    let high = 0;
    for (const sample of path.samples) {
      if (sample.time > impact.time)
        high = Math.max(high, sample.position.y - impact.position.y);
    }
    return (high * 100).toFixed(1);
  });

  function pace(ball: BallState): string {
    return Math.hypot(ball.velocity.x, ball.velocity.z).toFixed(2);
  }

  function spin(ball: BallState): number {
    const w = ball.angularVelocity;
    return Math.round(Math.hypot(w.x, w.y, w.z) / (2 * Math.PI));
  }

  function seek(seconds: number): void {
    playing = false;
    flight.seek(seconds);
  }

  function chooseShot(index: number): void {
    const example = shots.at(index);
    if (!example)
      return;
    preset = index;
    speed = example.launch.speed;
    angle = example.launch.angle;
    topspin = example.launch.topspin;
    sidespin = example.launch.sidespin;
    compare = index === 0 ? "flat" : "off";
    air = true;
    bounce = true;
    playing = true;
    flight.playing = true;
  }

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
      {#if shot}
        <select
          aria-label="Shot preset"
          title="Shot presets"
          value={preset}
          onchange={(event) => chooseShot(event.currentTarget.selectedIndex)}
        >
          {#each shots as example, index (example.name)}
            <option value={index}>{example.name}</option>
          {/each}
        </select>
      {:else}
        <button onclick={() => shot = true}>Shot</button>
      {/if}
      <button aria-pressed={!shot} onclick={() => shot = false}>Drop</button>
    </div>
    <button class="toggle" aria-pressed={air} onclick={() => air = !air}><span></span> Air</button>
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
        <strong class={{ net: path.net || !!path.miss, legal: outcome.endsWith("· in") }}
          >{result}</strong
        >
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
      <span class="baseline">{shot ? outcome + " · " : ""}Gravity only</span>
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
  <div class="impact">
    <button class="toggle" aria-pressed={bounce} onclick={() => bounce = !bounce}>
      <span></span> Bounce
    </button>
    <div class="readings">
      {#if !impact}
        <span>No contact</span>
      {:else if !bounce}
        <span>Stop at contact</span>
      {:else if shot}
        <span title="Horizontal speed before and after contact">
          Pace <strong>{pace(impact.incoming)} → {pace(impact.outgoing)} m/s</strong>
        </span>
        <span title="Total spin before and after contact">
          Spin <strong>{spin(impact.incoming)} → {spin(impact.outgoing)} rps</strong>
        </span>
      {:else}
        <span>Rebound <strong>{peak} cm</strong></span>
      {/if}
    </div>
    <button
      class="jump"
      aria-label="Pause at impact"
      title="Pause at impact"
      disabled={!impact}
      onclick={() => seek(impact?.time ?? duration)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 5q6 0 9 13Q15 6 22 9M6 21h10" />
      </svg>
      <span>Impact</span>
    </button>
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
      oninput={(event) => seek(event.currentTarget.valueAsNumber)}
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

  .options, .settings, .impact, .readings, .playback, .switch, button, .compare {
    display: flex;
    gap: 1rem;
    align-items: center;
  }

  .options, .compare, .toggle, .jump {
    gap: 0.6rem;
  }

  .options {
    margin-bottom: 0.9rem;
  }

  .toggle, .clear, .jump {
    background: #ffffff13;
  }

  .toggle span {
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 50%;
    background: #8793a1;
  }

  .toggle[aria-pressed=true] span {
    background: #079b87;
  }

  button:disabled {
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

  .legal {
    color: #4effe3;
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

  .switch select, button[aria-pressed=true] {
    color: #162d49;
    background: white;
  }

  .switch select {
    color-scheme: light;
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

  .impact {
    justify-content: space-between;
    margin-top: 0.8rem;
    white-space: nowrap;
  }

  .readings {
    color: #cad9e8;
  }

  .jump svg {
    fill: none;
    stroke: #ff9555;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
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

    .settings, .playback, .impact, .readings {
      gap: 0.55rem;
    }

    .options {
      margin-bottom: 0.55rem;
    }

    .playback {
      margin-top: 0.55rem;
      padding-top: 0.55rem;
    }

    .switch button, .clear, .toggle, .jump {
      padding: 0 0.5rem;
    }
  }

  @media (max-width: 34rem), (max-height: 480px) {
    .options, .settings {
      flex-wrap: wrap;
    }

    .switch select {
      padding: 0 0.25rem;
    }

    .options {
      column-gap: 0.3rem;
    }

    label {
      flex-basis: 45%;
    }

    .compare {
      flex-grow: 1;
      justify-content: flex-end;
    }

    .impact {
      gap: 0.3rem;
      margin-top: 0.45rem;
    }

    .readings {
      flex-direction: column;
      gap: 0;
      align-items: flex-start;
      font-size: 0.68rem;
    }

    .jump span {
      display: none;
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

    .impact .toggle {
      gap: 0.35rem;
    }

    .switch button, .clear, .toggle {
      padding: 0 0.35rem;
    }

    .toggle {
      gap: 0.25rem;
    }

    .options {
      margin-bottom: 0.35rem;
    }

    .playback {
      margin-top: 0.35rem;
      padding-top: 0.35rem;
    }
  }

  @media (min-width: 500px) and (max-height: 340px) {
    button, select {
      height: 1.75rem;
    }
  }

  @media (max-width: 23rem) {
    .switch button {
      padding: 0 0.35rem;
    }
  }
</style>
