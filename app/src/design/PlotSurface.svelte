<script lang="ts">
  // The surface of the map: an svg you can move in. Where it answers the keyboard the caller gives it its role, stop and
  // name; a `data-plot` of `static` leaves touch to the page.
  import type { Snippet } from 'svelte';
  let {
    el = $bindable(),
    children,
    ...rest
  }: {
    el?: SVGSVGElement;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<svg {...rest} bind:this={el}>
  {@render children()}
</svg>

<style>
  svg {
    display: block;
    touch-action: none;
    user-select: none;
  }
  svg[data-plot="static"] {
    touch-action: pan-y pinch-zoom;
  }
</style>
