<script lang="ts">
  import { localLineup, type MatchFormat } from "@table-tennis/game";

  import GameCanvas from "./GameCanvas.svelte";

  const names = { player: "You", bot: "Bot" };
  let format = $state<MatchFormat>("singles");
  const lineup = $derived(localLineup(format));
</script>

<main>
  <h1>Table Tennis</h1>
  <GameCanvas />
  <fieldset>
    <legend>Local match preview</legend>
    <div class="formats">
      <label><input type="radio" bind:group={format} value="singles" />1v1</label>
      <label><input type="radio" bind:group={format} value="doubles" />2v2</label>
    </div>
  </fieldset>
  <output>
    {lineup.home.map((slot) => names[slot]).join(" + ")} <span>vs</span>
    {lineup.away.map((slot) => names[slot]).join(" + ")}
  </output>
</main>
