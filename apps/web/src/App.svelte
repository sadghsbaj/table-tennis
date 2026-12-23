<script lang="ts">
  import ControlPreview from "./ControlPreview.svelte";
  import Court from "./Court.svelte";

  let controls = $state(location.hash === "#controls");
</script>

<svelte:window onhashchange={() => controls = location.hash === "#controls"} />

{#if controls}
  <ControlPreview />
{:else}
  <Court />
{/if}
