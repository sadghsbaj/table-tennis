<script lang="ts">
  import { createFrameMeter } from "./frame-rate";

  let fps = $state<number | null>(null);
  const meter = createFrameMeter((value) => fps = value);

  export const { frame, reset } = meter;
</script>

<span class="fps">{fps ?? "–"} FPS</span>

<style>
  .fps {
    position: fixed;
    top: 0.35rem;
    right: 0.6rem;
    z-index: 1;
    min-width: 7ch;
    padding: 0.15rem 0.45rem;
    border-radius: 0.35rem;
    color: #ff5555;
    background: #0c1525ed;
    font: 700 0.875rem/1.3 ui-monospace, monospace;
    text-align: right;
    pointer-events: none;
    user-select: none;
  }
</style>
