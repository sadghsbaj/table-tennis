<script lang="ts">
  import ControlPreview from "./ControlPreview.svelte";
  import Viewer from "./Viewer.svelte";

  let route = $state(location.hash);
</script>

<svelte:window onhashchange={() => route = location.hash} />

{#if route === "#controls"}
  <ControlPreview />
{:else}
  {#key route}
    <Viewer
      mode={route === "#character" ? "character" : route === "#flight" ? "flight" : "court"}
    />
  {/key}
{/if}
