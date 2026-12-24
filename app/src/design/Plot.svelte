<script lang="ts">
  // A chart you can move in: one stop for the keyboard, with the arrow keys for its points. `link`: a click opens the
  // picked one. `width` is the room it has and `zoom` how large text is beside the usual size, so a drawing can leave
  // room for its words.
  import type { Snippet } from 'svelte';
  let {
    link = false,
    width = $bindable(0),
    zoom = $bindable(1),
    children,
    ...rest
  }: {
    link?: boolean;
    width?: number;
    zoom?: number;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
  let rem = $state(0);
  $effect(() => {
    if (rem) zoom = rem / 16;
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  {...rest}
  class={['plot', link && 'link']}
  role="group"
  tabindex="0"
  bind:clientWidth={width}
>
  <span class="rem" aria-hidden="true" bind:clientWidth={rem}></span>
  {@render children()}
</div>

<style>
  .plot {
    position: relative;
    border-radius: var(--r-md);
    touch-action: pan-y;
  }
  .rem {
    position: absolute;
    width: 1rem;
    visibility: hidden;
  }
  .link {
    cursor: pointer;
  }
  .plot > :global(svg) {
    display: block;
    overflow: visible;
  }
</style>
