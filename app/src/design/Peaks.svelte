<script lang="ts">
  // A take as bars, one per peak (0 to 1), stretched to the room it gets.
  let { peaks, label }: { peaks: number[]; label: string } = $props();
</script>

<svg
  viewBox="0 0 {peaks.length * 6} 48"
  preserveAspectRatio="none"
  role="img"
  aria-label={label}
>
  {#each peaks as p, i (i)}
    <rect
      x={i * 6}
      y={24 - Math.max(1, p * 22)}
      width="4"
      height={Math.max(2, p * 44)}
      rx="2"
    />
  {/each}
</svg>

<style>
  svg {
    flex: 1;
    min-width: 0;
    height: 48px;
  }
  rect {
    fill: var(--accent-data);
    opacity: 0.6;
  }
</style>
