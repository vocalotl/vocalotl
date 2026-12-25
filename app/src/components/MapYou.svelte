<svelte:options namespace="svg" />

<script lang="ts">
  // Your position on the map plot (part of its svg): a diamond with "You" beside it, or in a preview the `label`. The
  // words take the other side of the diamond where they would cross an edge of the plot.
  import Mark from '../design/Mark.svelte';
  import PlotPart from '../design/PlotPart.svelte';
  let {
    x,
    y,
    preview = false,
    label,
    plot,
  }: {
    x: number;
    y: number;
    preview?: boolean;
    label?: string;
    /** The plot's edges, in the svg's units. */
    plot: { r: number; t: number; b: number };
  } = $props();
  const words = $derived(preview ? label : 'You');
  const width = $derived(preview ? (label?.length ?? 0) * 7.4 + 20 : 44);
  const left = $derived(x <= plot.r && x + 14 + width > plot.r);
  /** From the diamond to the middle of the words: up on the map, down in a preview (under the card's own words). */
  const rise = $derived.by(() => {
    const d = preview ? 22 : -21;
    const out = d > 0 ? y + d + 11 > plot.b : y + d - 11 < plot.t;
    return out ? -d : d;
  });
</script>

<g transform="translate({x} {y})">
  <PlotPart part="drop">
    <Mark kind="you" large x={0} y={0} data-testid="you" />
  </PlotPart>
  {#if words}
    <g
      transform="translate({left ? -14 - width : 14} {rise + 4})"
      aria-hidden="true"
      data-testid="you-words"
    >
      <Mark kind="you-label" x={0} y={0} {width}>{words}</Mark>
    </g>
  {/if}
</g>
