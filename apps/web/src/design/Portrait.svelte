<script lang="ts">
  import type { Appearance } from "@table-tennis/game";

  import { hairColors, irises, kits, tones } from "../rendering/partner/palette";

  let { look }: { look: Appearance } = $props();
  const color = $derived(hairColors[look.shade]);
  const skin = $derived(tones[look.skin][0]);
  const kit = $derived(kits[look.kit]);
</script>

<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" aria-hidden="true">
  <rect width="96" height="96" fill={kit.Team} />
  <path fill="#ffffff" opacity=".29" d="M0 0h96v16L0 90z" />
  {#if look.hair === "Bob"}
    <path fill={color} d="M19 36q0-26 29-26t30 24l6 40q-24 13-72 0z" />
  {:else if look.hair === "Buns"}
    <circle cx="19" cy="27" r="13" fill={color} />
    <circle cx="77" cy="27" r="13" fill={color} />
  {/if}
  <path fill={kit.Midnight} d="M2 96Q6 76 35 71h23q27 3 35 25" />
  <path fill={skin} d="M35 55h24v20q-9 13-24 0z" />
  <path fill="#35132b" opacity=".24" d="m35 59 24 6v10l-8 3-16-9z" />
  <path fill={kit.Team} d="M13 96q4-11 19-16 13 13 30 1l17 15z" />
  <path fill="#ffeeda" d="M30 74q15 14 33 2v5q-17 13-33-2z" />
  <path fill={skin} d="m31 46q-15-8-10 5 2 7 11 8m38-16q12-6 7 8-2 6-10 6z" />
  <path fill={skin} d="M25 29Q27 8 58 16q17 4 15 26l-3 15q-4 12-15 15-15-1-24-14z" />
  <path
    fill="#ffdeb4"
    opacity=".16"
    d="M25 29Q27 8 58 16q17 4 15 26l-3 15q-4 12-15 15-15-1-24-14z"
  />
  <path fill="#591b20" opacity=".2" d="m26 39 15-3-7 11 2 10q5 9 20 15-18-1-27-15z" />
  {#if look.hair === "Parted"}
    <path
      fill={color}
      d="m26 51-6-10-1-13-7-1 13-12-5-3 19-3 6-6 1 5 20-5-4 6q14 1 20 16l-7-2 1 16-8-14-10 9 1-10-21 14 3-10-12 8z"
    />
    <path fill="#fff" opacity=".13" d="m28 20 13-8-4 6L58 9l-5 7 15-2-26 9 4-6z" />
  {:else if look.hair === "Crop"}
    <path fill={color} d="M25 49Q8 11 49 9q28 1 25 32l-7-15-14 3-19-3z" />
  {:else if look.hair === "Bob"}
    <path fill={color} d="M25 67Q8 10 52 9q26-1 26 35l-5 14q2-24-16-35-14 14-24 17L29 69z" />
  {:else}
    <path
      fill={color}
      d="M22 66Q8 11 47 8q32-3 28 34L62 25l2 10-13-11q-5 10-16 15l4-13q-9 7-11 33z"
    />
  {/if}
  <path fill="#fff" d="m39 46 12 1q-4 10-12-1m21 0 10-3q-2 11-10 3" />
  <path fill={irises[look.eyes]} d="M45 46v5q5 2 5-5m13-1v5q5 0 4-6" />
  <path fill={color} d="m38 42 13 3-1-4-10-1m20 4 10-4-2-2-8 3" />
  {#if look.body === "Female"}
    <path fill="#341837" d="m37 43 14 4-12 1m21-2 12-6-2 5" />
  {/if}
  <path fill="#481b24" opacity=".8" d="M50 60q5 3 11-1-3 6-11 1" />
  <path fill="#591b20" opacity=".4" d="m57 48 3 6-5 1z" />
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    border-radius: 50%;
  }
</style>
