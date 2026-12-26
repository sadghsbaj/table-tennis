<script lang="ts">
  import Check from "@lucide/svelte/icons/check";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Dices from "@lucide/svelte/icons/dices";
  import PersonStanding from "@lucide/svelte/icons/person-standing";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import ScanFace from "@lucide/svelte/icons/scan-face";
  import Shirt from "@lucide/svelte/icons/shirt";
  import TableTennis from "@lucide/svelte/icons/table-tennis";
  import { encodeLook, styles, type Appearance } from "@table-tennis/game";
  import { onMount, untrack } from "svelte";

  import { hairColors, irises, kits, paddles, tones } from "../rendering/partner/palette";
  import { preview, type Framing, type Preview } from "../rendering/partner/preview";

  import Portrait from "./Portrait.svelte";
  import Segments from "./Segments.svelte";
  import Tooltip from "./Tooltip.svelte";
  import "./character.css";

  let { look, save, saving }: {
    look: Appearance;
    save: (next: Appearance) => void;
    saving: boolean;
  } = $props();

  let draft = $state.raw<Appearance>(untrack(() => look));
  let frame = $state<Framing>("Full");
  let canvas: HTMLCanvasElement;
  let studio = $state.raw<Preview>();
  let state = $state<"loading" | "ready" | "failed">("loading");
  let visible = $state<string>();
  let lastX = 0;
  let styled = false;
  const changed = $derived(encodeLook(look) !== encodeLook(draft));
  const cameras = [
    { name: "Full", label: "Full body", icon: PersonStanding },
    { name: "Face", label: "Face", icon: ScanFace },
    { name: "Outfit", label: "Outfit", icon: Shirt },
    { name: "Paddle", label: "Paddle", icon: TableTennis },
  ] as const;

  const skin = Object.fromEntries(styles.skin.map((name) => [name, tones[name][0]]));
  const uniforms = Object.fromEntries(
    styles.kit.map((name) => {
      const { Midnight, Team, Coral } = kits[name];
      return [name, `linear-gradient(155deg,${Midnight} 42%, ${Coral} 43% 51%, ${Team} 52%)`];
    }),
  );
  const rackets = Object.fromEntries(
    styles.paddle.map((name) => {
      const { rubber, grip, inlay } = paddles[name];
      const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
      return [
        name,
        `linear-gradient(135deg,${hex(rubber)} 67%,${hex(inlay)} 68% 74%,${hex(grip)} 75%)`,
      ];
    }),
  );

  onMount(() => {
    studio = preview(canvas, (shown) => {
      state = shown ? "ready" : "failed";
      visible = shown && encodeLook(shown);
    });
    if (!studio)
      state = "failed";
    return () => studio?.dispose();
  });
  $effect(() => studio?.change(draft));
  $effect(() => studio?.frame(frame));

  function body(value: string): void {
    if (value !== "Male" && value !== "Female")
      return;
    const hair = styled || draft.hair !== (draft.body === "Male" ? "Parted" : "Buns")
      ? draft.hair
      : value === "Male" ? "Parted" : "Buns";
    draft = { ...draft, body: value, hair };
    frame = "Full";
  }

  function paint(field: keyof Appearance, value: string): void {
    const choices: readonly string[] = styles[field];
    if (!choices.includes(value))
      return;
    if (field === "hair")
      styled = true;
    draft = Object.assign({ ...draft }, { [field]: value });
    frame = field === "paddle" ? "Paddle" : field === "kit" ? "Outfit" : "Face";
  }

  function shuffle(): void {
    const next = { ...draft };
    for (const [field, values] of Object.entries(styles))
      Object.assign(next, { [field]: values[Math.floor(Math.random() * values.length)] });
    draft = next;
    styled = true;
    frame = "Full";
  }

  function undo(): void {
    draft = look;
    frame = "Full";
    styled = false;
  }

  function drag(event: PointerEvent): void {
    if (canvas.hasPointerCapture(event.pointerId)) {
      studio?.rotate((event.clientX - lastX) * 5 / canvas.clientWidth);
      lastX = event.clientX;
    }
  }

  function focus(next: Framing): void {
    if (next === frame)
      studio?.frame(frame);
    else
      frame = next;
  }
</script>

<div class="locker-controls" aria-busy={saving}>
  <div class="heading">
    <h1>Character</h1>
    <div class="tools">
      {#if changed}
        <Tooltip label="Undo changes">
          {#snippet children(id)}
            <button aria-labelledby={id} class="glass reset" disabled={saving} onclick={undo}>
              <RotateCcw size={19} />
            </button>
          {/snippet}
        </Tooltip>
      {/if}
      <Tooltip label="Randomize">
        {#snippet children(id)}
          <button aria-labelledby={id} class="glass dice" disabled={saving} onclick={shuffle}>
            <Dices size={22} />
          </button>
        {/snippet}
      </Tooltip>
    </div>
  </div>
  <div class="panel wardrobe">
    <i class="glass surface"></i>
    <div class="options" inert={saving}>
      <Segments label="Player" items={styles.body} value={draft.body} change={body} />
      <Segments
        label="Hairstyle"
        items={styles.hair}
        value={draft.hair}
        change={(v) => paint("hair", v)}
      />
      <Segments
        label="Hair color"
        items={styles.shade}
        value={draft.shade}
        swatches={hairColors}
        change={(v) => paint("shade", v)}
      />
      <Segments
        label="Skin tone"
        items={styles.skin}
        value={draft.skin}
        swatches={skin}
        change={(v) => paint("skin", v)}
      />
      <Segments
        label="Eyes"
        items={styles.eyes}
        value={draft.eyes}
        swatches={irises}
        change={(v) => paint("eyes", v)}
      />
      <Segments
        label="Kit"
        items={styles.kit}
        value={draft.kit}
        swatches={uniforms}
        change={(v) => paint("kit", v)}
      />
      <Segments
        label="Paddle"
        items={styles.paddle}
        value={draft.paddle}
        swatches={rackets}
        change={(v) => paint("paddle", v)}
      />
    </div>
    <button
      class="glass primary row save-look"
      disabled={!changed || saving}
      onclick={() => save(draft)}
    >
      <Check size={23} /><span>{saving ? "Saving…" : "Save changes"}</span>
    </button>
  </div>
</div>

<div class={["showroom", { closeup: frame !== "Full" }]}>
  <canvas
    bind:this={canvas}
    class={{ ready: state === "ready" }}
    aria-label="Character preview"
    data-character={visible}
    data-view={frame}
    onpointerdown={(e) => {
      if (e.button === 0) {
        lastX = e.clientX;
        canvas.setPointerCapture(e.pointerId);
      }
    }}
    onpointermove={drag}
  ></canvas>
  {#if state === "failed"}
    <div class="fallback">
      <Portrait look={draft} />
    </div>
  {:else if state === "loading" || visible !== encodeLook(draft)}
    <div class="spinner" aria-label="Loading preview"></div>
  {/if}
  {#if state === "ready"}
    <div class="glass camera" role="group" aria-label="Preview camera">
      <button aria-label="Rotate left" onclick={() => studio?.rotate(-Math.PI / 4)}>
        <ChevronLeft size={22} />
      </button>
      {#each cameras as view (view.name)}
        <Tooltip label={view.label}>
          {#snippet children(id)}
            <button
              aria-labelledby={id}
              aria-pressed={frame === view.name}
              onclick={() => focus(view.name)}
            >
              <view.icon size={22} />
            </button>
          {/snippet}
        </Tooltip>
      {/each}
      <button aria-label="Rotate right" onclick={() => studio?.rotate(Math.PI / 4)}>
        <ChevronRight size={22} />
      </button>
    </div>
  {/if}
</div>
