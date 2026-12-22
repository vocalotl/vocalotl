<svelte:options namespace="svg" />

<script lang="ts">
  // Grid lines, tick numbers and axis titles of the map plot (parts of its svg).
  import type { Box } from '../lib/mapgeom';
  import { tickText } from '../lib/mapplot';
  import { resPct } from '../lib/resonance';

  let {
    box,
    x,
    y,
    xTicks,
    yTicks,
    preview = false,
  }: {
    box: Box;
    x: (v: number) => number;
    y: (v: number) => number;
    xTicks: number[];
    yTicks: number[];
    /** Titles without units, and no arrows. */
    preview?: boolean;
  } = $props();
  const right = $derived(box.w - box.r);
  const bottom = $derived(box.h - box.b);
</script>

{#each yTicks as t, ti (ti)}
  <line
    x1={box.l}
    x2={right}
    y1={y(t)}
    y2={y(t)}
    class="grid"
  />
  <text
    x={box.l - 8}
    y={y(t)}
    class="tick"
    text-anchor="end"
    dominant-baseline="middle"
    >{resPct(t)}</text
  >
{/each}
{#each xTicks as t, ti (ti)}
  <line
    x1={x(t)}
    x2={x(t)}
    y1={box.t}
    y2={bottom}
    class="grid"
  />
  <text x={x(t)} y={bottom + 18} class="tick" text-anchor="middle"
    >{tickText(t)}</text
  >
{/each}
<text
  x={(box.l + right) / 2}
  y={box.h - 6}
  class="axis"
  text-anchor="middle"
>
  {preview ? 'Pitch' : 'Pitch (Hz)'}
</text>
<text
  transform="translate(13 {(box.t + bottom) / 2}) rotate(-90)"
  class="axis"
  text-anchor="middle"
>
  {preview ? 'Resonance' : 'Resonance (%)'}
</text>
{#if !preview}
  <!-- what the directions mean, not who is where -->
  <text x={box.l} y={box.h - 6} class="axis dir">← lower</text>
  <text x={right} y={box.h - 6} class="axis dir" text-anchor="end">higher →</text>
{/if}

<style>
  .grid {
    stroke: var(--border-soft);
    stroke-width: 1;
    opacity: 0.6;
  }
  .tick,
  .axis {
    fill: var(--text-muted);
    font-size: 12.5px;
  }
  .axis {
    font-size: 13px;
  }
  .dir {
    fill: var(--text);
    font-weight: 600;
  }
</style>
