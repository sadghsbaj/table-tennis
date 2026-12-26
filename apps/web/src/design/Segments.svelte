<script lang="ts">
  import LockKeyhole from "@lucide/svelte/icons/lock-keyhole";

  import Tooltip from "./Tooltip.svelte";

  let { label, items, value, change, disabled, icons, swatches }: {
    label: string;
    items: readonly string[];
    value: string;
    change?: (value: string) => void;
    disabled?: string;
    icons?: Record<string, typeof LockKeyhole>;
    swatches?: Record<string, string>;
  } = $props();

  const directions: Record<string, number> = {
    ArrowRight: 1,
    ArrowDown: 1,
    ArrowLeft: -1,
    ArrowUp: -1,
  };
  let group: HTMLDivElement;
  let arrows = $state(false);

  function leave(event: FocusEvent): void {
    if (!(event.relatedTarget instanceof Node && group.contains(event.relatedTarget)))
      arrows = false;
  }

  function navigate(event: KeyboardEvent & { currentTarget: HTMLButtonElement }): void {
    if (event.altKey || event.ctrlKey || event.metaKey)
      return;
    const { key, currentTarget } = event;
    const delta = directions[key] ?? 0;
    if (!delta && key !== "Home" && key !== "End")
      return;
    event.preventDefault();
    arrows = true;
    const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>("button:enabled"));
    const index = key === "Home"
      ? 0
      : key === "End"
        ? buttons.length - 1
        : (buttons.indexOf(currentTarget) + delta + buttons.length) % buttons.length;
    const target = buttons[index];
    if (target && target !== currentTarget) {
      target.focus();
      target.click();
    }
  }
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

<div class={swatches ? "palette" : "setting"}>
  <strong>{label}{#if icons}<output>{value}</output>{/if}</strong>
  <div
    bind:this={group}
    class={[swatches ? "swatches" : "segments", { arrows }]}
    onfocusout={leave}
    role="group"
    aria-label={label}
    style:--count={items.length}
    style:--index={items.indexOf(value)}
  >
    {#if swatches}
      {#each items as item (item)}
        <Tooltip label={item}>
          {#snippet children(id)}
            <button
              style:--paint={swatches[item]}
              tabindex={value === item ? 0 : -1}
              onkeydown={navigate}
              aria-pressed={value === item}
              aria-labelledby={id}
              onclick={() => change?.(item)}
            >
              <i></i>
            </button>
          {/snippet}
        </Tooltip>
      {/each}
    {:else}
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
          tabindex={value === item ? 0 : -1}
          onkeydown={navigate}
          aria-pressed={value === item}
          aria-label={item}
          title={icons ? item : undefined}
          disabled={item === disabled}
          onclick={() => change?.(item)}
        >
          {@render content(item)}
        </button>
      {/each}
    {/if}
  </div>
</div>
