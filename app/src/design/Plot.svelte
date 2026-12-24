<script lang="ts">
  // A chart you can move in: one stop for the keyboard, with the arrow keys for its points. `link`: a click opens the
  // picked one. `width` is the room it has.
  import type { Snippet } from 'svelte';
  let {
    link = false,
    width = $bindable(0),
    children,
    ...rest
  }: {
    link?: boolean;
    width?: number;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  {...rest}
  class={['plot', link && 'link']}
  role="group"
  tabindex="0"
  bind:clientWidth={width}
>
  {@render children()}
</div>

<style>
  .plot {
    position: relative;
    border-radius: var(--r-md);
    touch-action: pan-y;
  }
  .link {
    cursor: pointer;
  }
  .plot > :global(svg) {
    display: block;
    overflow: visible;
  }
</style>
