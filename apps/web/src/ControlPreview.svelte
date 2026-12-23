<script lang="ts">
  import { createBallPreview, type MatchFormat } from "@table-tennis/game";

  import GameCanvas from "./GameCanvas.svelte";

  const names = { player: "You", bot: "Bot" };
  let format = $state<MatchFormat>("singles");
  const preview = $derived(createBallPreview(format));
</script>

<main class="controls">
  <a class="back" href="#court">← Court</a>
  <h1>Table Tennis</h1>
  <GameCanvas {preview} />
  <fieldset>
    <legend>Local match preview</legend>
    <div class="formats">
      <label><input type="radio" bind:group={format} value="singles" />1v1</label>
      <label><input type="radio" bind:group={format} value="doubles" />2v2</label>
    </div>
  </fieldset>
  <output>
    {preview.state.home.map((slot) => names[slot.controller]).join(" + ")} <span>vs</span>
    {preview.state.away.map((slot) => names[slot.controller]).join(" + ")}
  </output>
</main>

<style>
  .back {
    position: absolute;
    top: 1rem;
    left: 1rem;
    color: #fff9e8;
    font-size: 0.9rem;
    font-weight: 700;
    text-decoration: none;
  }

  .back:hover {
    text-decoration: underline;
  }
</style>
