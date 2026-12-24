<svelte:options namespace="svg" />

<script lang="ts">
  // What a goal aims at, inside a chart's svg, in the svg's units: the range to reach on a strip (`band`) or on a map
  // (`area`), the place to stay (`near`), the way to go (`toward`), and on a chart over time the range between two
  // dotted edges (`over-time`).
  let {
    look,
    x,
    y,
    width,
    height = 0,
    ...rest
  }: {
    look: 'band' | 'area' | 'near' | 'toward' | 'over-time';
    x: number;
    /** The top edge; for `toward` the centre line. */
    y: number;
    /** For `toward`: how far it goes, negative to the left. */
    width: number;
    height?: number;
    [k: string]: unknown;
  } = $props();
  const tip = $derived(x + width);
  const back = $derived(tip - Math.sign(width) * 10);
</script>

{#if look === 'toward'}
  <g {...rest} class="toward">
    <line x1={x} x2={tip} y1={y} y2={y} />
    <path d="M{back} {y - 8}L{tip} {y}L{back} {y + 8}" />
  </g>
{:else if look === 'over-time'}
  <rect
    {...rest}
    class="over-time"
    {x}
    {y}
    {width}
    height={Math.max(1, height)}
  />
  <line class="edge" x1={x} x2={x + width} y1={y} y2={y} />
  <line class="edge" x1={x} x2={x + width} y1={y + height} y2={y + height} />
{:else}
  <rect
    {...rest}
    class={look}
    {x}
    {y}
    {width}
    {height}
    rx={look === 'area' ? 8 : 6}
  />
{/if}

<style>
  rect {
    fill: var(--accent-soft);
    stroke: var(--accent-data);
  }
  .over-time {
    stroke: none;
  }
  .edge {
    stroke: var(--accent-data);
    stroke-dasharray: 2 3;
  }
  .band {
    stroke-width: 1.5;
  }
  .area {
    fill-opacity: 0.55;
    stroke-width: 2;
    stroke-dasharray: 6 4;
  }
  .near {
    stroke-dasharray: 3 3;
  }
  .toward line {
    stroke: var(--accent-data);
    stroke-width: 4;
  }
  .toward path {
    fill: none;
    stroke: var(--accent-data);
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
