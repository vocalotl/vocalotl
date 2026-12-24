<svelte:options namespace="svg" />

<script lang="ts">
  // The ring around the voice (or you) under the pointer or selected on the map plot (part of its svg).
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
  <g class="grow">
    {#if at.shape !== 'you'}
      <path
        d={markerPath([[0, 0]], at.shape, r)}
        fill={at.color}
        fill-opacity={selected ? undefined : 0.9}
      />
    {/if}
    <circle
      r={ring}
      class="ring"
      style:stroke={selected || at.shape === 'you' ? undefined : at.color}
    />
  </g>
</g>

<style>
  .ring {
    fill: none;
    stroke: var(--text);
    stroke-width: 2;
  }
  .grow {
    animation: grow var(--dur-instant) var(--ease-standard);
  }
  @keyframes grow {
    from {
      transform: scale(0.625);
    }
  }
</style>
