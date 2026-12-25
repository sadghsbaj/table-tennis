<script lang="ts">
  import LockKeyhole from "@lucide/svelte/icons/lock-keyhole";

  let { label, items, value, change, disabled, icons }: {
    label: string;
    items: string[];
    value: string;
    change?: (value: string) => void;
    disabled?: string;
    icons?: Record<string, typeof LockKeyhole>;
  } = $props();
</script>

{#snippet content(item: string)}
  {let Icon = $derived(icons?.[item])}
  {#if Icon}
    <Icon size={21} />
  {:else}
    <span>{item}</span>
    {#if item === disabled}
      <LockKeyhole size={15} />
    {/if}
  {/if}
{/snippet}

<div class="setting">
  <strong>{label}{#if icons}<output>{value}</output>{/if}</strong>
  <div
    class="segments"
    role="group"
    aria-label={label}
    style:--count={items.length}
    style:--index={items.indexOf(value)}
  >
    <!-- Move the white fill and its dark ink together, even across intervening options. -->
    <div class="rail" aria-hidden="true">
      <div class="thumb">
        <div class="inverted">
          {#each items as item (item)}
            <div>{@render content(item)}</div>
          {/each}
        </div>
      </div>
    </div>
    {#each items as item (item)}
      <button
        aria-pressed={value === item}
        aria-label={item}
        title={icons ? item : undefined}
        disabled={item === disabled}
        onclick={() => change?.(item)}
      >
        {@render content(item)}
      </button>
    {/each}
  </div>
</div>
