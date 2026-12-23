<script lang="ts">
  let { x, y, held }: { x: number; y: number; held: boolean } = $props();
</script>

<span class="field" aria-hidden="true">
  <span class="travel">
    <svg
      class={["paddle", { held }]}
      style:left={50 + x * 50 + "%"}
      style:top={50 + y * 50 + "%"}
      viewBox="-40 -40 80 100"
      fill="none"
    >
      <circle r="35" stroke="#fff9e8" stroke-width="2" />
      <g transform="rotate(-32)">
        <path d="M-9 24 L-10 55 Q0 59 10 55 L9 24" fill="#ffcc8f" />
        <path d="M-5 24 L-6 55 H6 L5 24" fill="#133b40" />
        <circle r="25" transform="translate(0 3) scale(1 1.12)" fill="#ffc185" />
        <circle r="25" transform="scale(1 1.12)" fill="#ff594c" />
        <path d="M-17 -9 Q-13 -19 0 -21" stroke="#ff9b80" stroke-linecap="round" stroke-width="3" />
        <path d="M-17 20 H17 Q0 37 -17 20" fill="#ffd7a0" />
      </g>
    </svg>
  </span>
</span>

<style>
  .field {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border: 1px solid #b5fff860;
    border-radius: 1rem;
    box-shadow: inset 0 0 2rem #001f2433;
    background:
      linear-gradient(#e4fff614 1px, transparent 1px) center / 100% 2rem,
      linear-gradient(90deg, #e4fff614 1px, transparent 1px) center / 2rem 100%,
      radial-gradient(ellipse at center, #217769, #0c403e);
    pointer-events: none;
  }

  .travel {
    position: absolute;
    inset: 3rem;
  }

  .paddle {
    position: absolute;
    width: 4rem;
    filter: drop-shadow(0 5px 3px #001f2455);
    transform: translate(-50%, -40%);
  }

  .paddle > circle {
    opacity: 0;
  }

  .paddle.held > circle {
    opacity: 1;
  }
</style>
