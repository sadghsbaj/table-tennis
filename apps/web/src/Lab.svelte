<script lang="ts">
  import ControlPreview from "./ControlPreview.svelte";
  import Viewer from "./Viewer.svelte";

  let route = $state(location.hash);
  const scene = $derived(route.slice(1));
</script>

<svelte:window onhashchange={() => route = location.hash} />

{#if route === "#controls"}
  <ControlPreview />
{:else}
  {#key route}
    <Viewer
      latency={scene === "latency"}
      mode={scene === "latency"
        ? "rally"
        : scene === "duel" ||
          scene === "character" ||
          scene === "flight" ||
          scene === "machine" ||
          scene === "doubles" ||
          scene === "pair" ||
          scene === "rally" ||
          scene === "match" ||
          scene === "serve"
          ? scene
          : "court"}
    />
  {/key}
{/if}
