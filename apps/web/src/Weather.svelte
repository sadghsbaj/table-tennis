<script lang="ts">
  import type { Weather } from "./rendering/court/weather";
  import type { SceneViewer } from "./rendering/viewer";

  let { viewer, visible }: { viewer: SceneViewer; visible: boolean } = $props();
  const choices: Weather[] = ["Sunny", "Cloudy", "Rain", "Snow"];
  const key = "table-tennis.weather";

  function saved(): Weather {
    try {
      const mode = localStorage.getItem(key);
      return choices.find((value) => value === mode) ?? "Sunny";
    } catch {
      return "Sunny";
    }
  }

  let selected = $state<Weather>(saved());
  $effect(() => viewer.weather(selected));

  function select(mode: Weather): void {
    selected = mode;
    try {
      localStorage.setItem(key, mode);
    } catch {
      // The current view still works with storage blocked.
    }
  }
</script>

{#if visible}
  <div class="weather" role="group" aria-label="Weather">
    {#each choices as mode (mode)}
      <button
        aria-pressed={mode === selected}
        aria-label={mode}
        title={mode}
        onclick={() => select(mode)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {#if mode === "Sunny"}
            <circle cx="12" cy="12" r="4.3" />
            <path
              d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"
            />
          {:else if mode === "Snow"}
            <path
              d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 2 3-2M9 20l3-2 3 2M4 10l2.8-1-0.3-3.1M20 14l-2.8 1 0.3 3.1M4 14l2.8 1-0.3 3.1M20 10l-2.8-1 0.3-3.1"
            />
          {:else}
            <path
              transform={mode === "Rain" ? "translate(0,-3)" : ""}
              d="M6.5 18a4.5 4.5 0 0 1-.7-8.94A6.3 6.3 0 0 1 18 10a4 4 0 0 1 0 8Z"
            />
            {#if mode === "Rain"}
              <path d="M8 18l-1 2m6-2-1.5 3.5M18 18l-1 2" />
            {/if}
          {/if}
        </svg>
        {#if mode === selected}<span>{mode}</span>{/if}
      </button>
    {/each}
  </div>
{/if}

<style>
  .weather {
    position: absolute;
    bottom: var(--edge);
    left: var(--edge);
    display: flex;
    padding: 0.35rem;
    border: 1px solid #ffffff42;
    border-radius: 2rem;
    box-shadow: 0 4px 24px #17263619;
    background: #12263de3;
    backdrop-filter: blur(18px);
  }

  button {
    display: flex;
    gap: 0.4rem;
    justify-content: center;
    align-items: center;
    height: 2.55rem;
    padding: 0 0.63rem;
    border: 0;
    border-radius: 2rem;
    color: white;
    background: transparent;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  button:hover {
    background: #ffffff25;
  }

  button[aria-pressed=true] {
    color: #102f45;
    background: #7ef1d8;
  }

  span {
    width: 3.55rem;
    font-size: 0.82rem;
  }

  svg {
    width: 1.28rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  :global(.machine) .weather {
    inset: 5.6rem var(--edge) auto auto;
  }

  :global(.machine:has(> footer.active)) .weather {
    display: none;
  }

  @media (max-width: 62rem) {
    .weather {
      inset: 5.6rem var(--edge) auto auto;
    }
    span {
      display: none;
    }
  }

  @media (max-width: 44rem), (max-height: 30rem) {
    :global(.machine) .weather {
      display: none;
    }
  }
</style>
