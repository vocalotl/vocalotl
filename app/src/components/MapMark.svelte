<svelte:options namespace="svg" />

<script lang="ts">
  // The ring around the voice (or you) under the pointer or selected on the map plot (part of its svg).
  import PlotPart from '../design/PlotPart.svelte';
  import { markerPath, type MarkAt } from '../lib/mapgeom';

  let {
    at,
    r,
    selected = false,
    ...rest
  }: {
    at: MarkAt;
    /** Radius of the voice's own mark. */
    r: number;
    selected?: boolean;
    [k: string]: unknown;
  } = $props();
  const ring = $derived(
    at.shape === 'you' ? (selected ? 19 : 17) : r + (selected ? 9 : 4),
  );
</script>

<g transform="translate({at.x} {at.y})" aria-hidden="true" {...rest}>
  <PlotPart part="appear">
    {#if at.shape !== 'you'}
      <PlotPart
        part="picked"
        d={markerPath([[0, 0]], at.shape, r)}
        color={at.color}
        fill-opacity={selected ? undefined : 0.9}
      />
    {/if}
    <PlotPart
      part="ring"
      r={ring}
      color={selected || at.shape === 'you' ? undefined : at.color}
    />
  </PlotPart>
</g>
