<script lang="ts">
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import LockKeyhole from "@lucide/svelte/icons/lock-keyhole";

  let { label, items, initial = 0 }: {
    label: string;
    items: { name: string; icon: typeof ArrowRight; action?: () => void }[];
    initial?: number;
  } = $props();

  let active = $derived(initial);
  let arrows = $state(false);
  let nav: HTMLElement;

  function move(direction: number): void {
    const next = items.map((_, index) => index).filter((index) => items[index]?.action);
    const index = next[(next.indexOf(active) + direction + next.length) % next.length];
    if (index === undefined)
      return;
    arrows = true;
    active = index;
    nav.querySelectorAll("button")[index]?.focus({ preventScroll: true });
  }

  export function keys(event: KeyboardEvent): void {
    if (event.key === "Tab")
      arrows = false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      move(event.key === "ArrowDown" ? 1 : -1);
      return;
    }
    if (event.target instanceof HTMLButtonElement && !nav.contains(event.target))
      return;
    if (event.key === "Enter" || event.code === "Space" || event.code === "KeyN") {
      event.preventDefault();
      if (!event.repeat)
        items[active]?.action?.();
    }
  }

  function hover(index: number): void {
    if (items[index]?.action) {
      arrows = true;
      active = index;
    }
  }
</script>

<nav bind:this={nav} aria-label={label} class={{ arrows }}>
  {#each items as item, i (item.name)}
    <button
      class={["row", { primary: active === i }]}
      disabled={!item.action}
      onpointermove={() => hover(i)}
      onfocus={() => active = i}
      onclick={item.action}
    >
      <i class="glass surface"></i> <item.icon size={28} /><span>{item.name}</span>
      {#if item.action}
        <ArrowRight size={24} />
      {:else}
        <LockKeyhole size={21} />
      {/if}
    </button>
  {/each}
</nav>
