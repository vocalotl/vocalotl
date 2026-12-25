<script lang="ts">
  // A recording as bars, one for each stretch of time, scaled to the loudest; those already played are coloured. It goes
  // inside a RangeSlider, which makes it something to point at.
  let { peaks, played }: { peaks: number[]; played: number } = $props();
  const W = 480;
  const H = 56;
  const bw = $derived(W / peaks.length);
</script>

<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true">
  {#each peaks as p, i (i)}
    <rect
      class:played={(i + 0.5) / peaks.length <= played}
      x={i * bw + bw * 0.18}
      width={bw * 0.64}
      y={H / 2 - Math.max(2, p * (H / 2 - 2))}
      height={Math.max(4, p * (H - 4))}
      rx={bw * 0.3}
    />
  {/each}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 56px;
  }
  rect {
    fill: var(--border-strong);
    transition: fill var(--dur-instant) var(--ease-standard);
  }
  :global(.lined:hover) rect:not(.played) {
    fill: var(--text-muted);
  }
  rect.played {
    fill: var(--accent);
  }
</style>
