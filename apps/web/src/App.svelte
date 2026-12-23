<script lang="ts">
  import { localLineup, type MatchFormat } from '@table-tennis/game'

  const names = { player: 'You', bot: 'Bot' }
  let format = $state<MatchFormat>('singles')
  const lineup = $derived(localLineup(format))
</script>

<main>
  <h1>Table Tennis</h1>
  <fieldset>
    <legend>Local match preview</legend>
    <label><input type="radio" bind:group={format} value="singles" />1v1</label>
    <label><input type="radio" bind:group={format} value="doubles" />2v2</label>
  </fieldset>
  <output>
    {lineup.home.map(slot => names[slot]).join(' + ')}
    <span>vs</span>
    {lineup.away.map(slot => names[slot]).join(' + ')}
  </output>
</main>
