<script lang="ts">
  import { opposite, type Difficulty, type Match, type MatchOptions } from "@table-tennis/game";
  let { score, started, active, result, cue, configure }: {
    score: Match;
    started: boolean;
    active: boolean;
    result: string;
    cue: string;
    configure: (options: MatchOptions) => void;
  } = $props();

  const levels: Difficulty[] = ["Easy", "Medium", "Hard"];
  const status = $derived(
    score.player === score.bot && score.bot >= 10
      ? "Deuce"
      : Math.max(score.player, score.bot) >= 10 ? "Game point" : "",
  );
  const server = $derived(score.server === "player" ? "You serve" : "Bot serves");
  const point = $derived(score.point === "player" ? "Your point" : "Bot point");
</script>

{#if active && !score.winner}
  <output aria-label="Match score">
    <strong class={{ serving: score.server === "player" }}>You <b>{score.player}</b></strong>
    <strong class={{ serving: score.server === "bot" }}><b>{score.bot}</b> Bot</strong>
    <span>{status || score.difficulty}</span>
    {#if result || cue}
      <small
        >{result ? result === "Let" ? "Let · Replay serve" : point + " · " + result : cue}</small
      >
    {/if}
  </output>
{:else}
  <section aria-label="Singles menu">
    <small>Singles · First to 11 · Win by 2</small>
    {#if started}
      <h2>{score.winner ? score.winner === "player" ? "You win" : "Bot wins" : "Paused"}</h2>
      <strong>You <b>{score.player} – {score.bot}</b> Bot</strong>
      <span>{score.difficulty} · {score.winner ? "Rematch swaps first serve" : server}</span>
    {:else}
      <h2>Choose your opponent</h2>
      <div>
        {#each levels as difficulty (difficulty)}
          <button
            aria-pressed={score.difficulty === difficulty}
            onclick={() => configure({ difficulty, first: score.first })}
          >
            {difficulty}
          </button>
        {/each}
      </div>
      <button
        onclick={() => configure({ difficulty: score.difficulty, first: opposite(score.first) })}
        aria-label="Change first server"
      >
        {server} first ⇄
      </button>
    {/if}
  </section>
{/if}

<style>
  output, section, output small {
    position: absolute;
    border: 1px solid #ffffff35;
    border-radius: 1.35rem;
    box-shadow: 0 6px 26px #17263622;
    color: white;
    background: #12263de8;
    font-weight: 650;
    backdrop-filter: blur(16px);
  }

  output, strong, div {
    display: flex;
    gap: 0.65rem;
    align-items: center;
  }

  output {
    top: min(var(--edge), 2dvh);
    left: var(--edge);
    padding: 0.55rem 1rem;
    pointer-events: none;
  }

  output strong {
    font-size: 0.82rem;
  }

  .serving {
    color: #7ef1d8;
  }

  .serving::before {
    content: "";
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 50%;
    background: #ff803d;
  }

  output strong:nth-child(2)::before {
    order: 1;
  }

  b {
    font-size: 1.4rem;
    font-variant-numeric: tabular-nums;
  }

  output span {
    padding-left: 0.7rem;
    border-left: 1px solid #ffffff45;
    font-size: 0.78rem;
  }

  output small {
    top: calc(100% + 0.4rem);
    left: 0;
    width: max-content;
    max-width: 80vw;
    padding: 0.42rem 0.85rem;
  }

  section {
    display: grid;
    gap: 0.8rem;
    justify-items: center;
    max-width: 90vw;
    padding: 1.35rem;
  }

  h2 {
    margin: 0;
    font-size: 1.3rem;
  }

  section small, section span {
    color: #c9dbe8;
  }

  section b {
    color: #7ef1d8;
    font-size: 2rem;
  }

  button {
    padding: 0.55rem 0.95rem;
    border: 0;
    border-radius: 2rem;
    color: white;
    background: #ffffff22;
    font: inherit;
    cursor: pointer;
  }

  button:hover {
    background: #ffffff44;
  }

  button[aria-pressed=true] {
    color: #12263d;
    background: #7ef1d8;
  }

  @media (max-width: 26rem), (max-height: 34rem) {
    output {
      top: 2.1rem;
    }
    section {
      gap: 0.5rem;
      padding: 0.75rem;
    }
    button {
      padding: 0.4rem 0.65rem;
    }
    h2 {
      font-size: 1rem;
    }
  }
</style>
