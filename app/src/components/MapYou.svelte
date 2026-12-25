<svelte:options namespace="svg" />

<script lang="ts">
  // Your position on the map plot (part of its svg): a diamond with "You" beside it, or in a preview the `label`.
  import Mark from '../design/Mark.svelte';
  import PlotPart from '../design/PlotPart.svelte';
  let {
    x,
    y,
    preview = false,
    label,
  }: { x: number; y: number; preview?: boolean; label?: string } = $props();
</script>

<g transform="translate({x} {y})">
  <PlotPart part="drop">
    <Mark kind="you" large x={0} y={0} data-testid="you" />
  </PlotPart>
  {#if !preview}
    <g transform="translate(14 -17)" aria-hidden="true">
      <Mark kind="you-label" x={0} y={0}>You</Mark>
    </g>
  {/if}
  {#if preview && label}
    <g transform="translate(14 26)" aria-hidden="true">
      <Mark kind="you-label" x={0} y={0} width={label.length * 7.4 + 20}
        >{label}</Mark
      >
    </g>
  {/if}
</g>
