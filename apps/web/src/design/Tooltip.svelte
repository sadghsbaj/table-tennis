<script lang="ts">
  import type { Snippet } from "svelte";

  let { label, children }: { label: string; children: Snippet<[string]> } = $props();
  const id = $props.id();
</script>

<div class="anchor">
  {@render children(id)} <span {id} role="tooltip" class="glass">{label}</span>
</div>

<style>
  .anchor {
    position: relative;
    display: flex;
    font-size: 15px;
  }

  [role=tooltip] {
    --layer: rgb(7 23 43 / 84%);
    position: absolute;
    bottom: calc(100% + 10px);
    left: 50%;
    padding: .8em .95em;
    border-radius: 1em;
    corner-shape: superellipse(1.6);
    white-space: nowrap;
    opacity: 0;
    transform: translate(-50%, 4px) scale(.97);
    transform-origin: center bottom;
    transition: opacity .12s, transform .18s var(--ease);
    pointer-events: none;
  }

  .anchor:is(:hover, :has(:focus-visible)) [role=tooltip] {
    opacity: 1;
    transform: translate(-50%, 0);
    transition-delay: .32s;
  }

  @media (max-width: 740px) {
    [role=tooltip] {
      right: 0;
      left: auto;
      translate: 50% 0;
    }
  }
</style>
