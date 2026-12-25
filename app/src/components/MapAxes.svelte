<svelte:options namespace="svg" />

<script lang="ts">
  // Grid lines, tick numbers and axis titles of the map plot (parts of its svg).
  import Axis from '../design/Axis.svelte';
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
  <Axis part="grid" fixed x1={box.l} x2={right} y1={y(t)} y2={y(t)} />
  <Axis
    part="tick"
    fixed
    x={box.l - 8}
    y={y(t)}
    text-anchor="end"
    dominant-baseline="middle"
    >{resPct(t)}</Axis
  >
{/each}
{#each xTicks as t, ti (ti)}
  <Axis part="grid" fixed x1={x(t)} x2={x(t)} y1={box.t} y2={bottom} />
  <Axis part="tick" fixed x={x(t)} y={bottom + 18} text-anchor="middle"
    >{tickText(t)}</Axis
  >
{/each}
<Axis
  part="tick"
  fixed
  x={(box.l + right) / 2}
  y={box.h - 6}
  text-anchor="middle"
>
  {preview ? 'Pitch' : 'Pitch (Hz)'}
</Axis>
<Axis
  part="tick"
  fixed
  transform="translate(13 {(box.t + bottom) / 2}) rotate(-90)"
  text-anchor="middle"
>
  {preview ? 'Resonance' : 'Resonance (%)'}
</Axis>
{#if !preview}
  <!-- what the directions mean, not who is where -->
  <Axis part="name" fixed x={box.l} y={box.h - 6}>← lower</Axis>
  <Axis part="name" fixed x={right} y={box.h - 6} text-anchor="end"
    >higher →</Axis
  >
{/if}
