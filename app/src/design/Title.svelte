<script lang="ts">
  // The heading of a screen that is not a page with a head bar, and of a decision in a card. Attributes go to the heading;
  // one that takes the focus when its screen opens shows no ring.
  import type { Snippet } from 'svelte';
  let {
    size,
    children,
    ...rest
  }: {
    /** hero: the word of a check. page: a first screen. card: the one card of a screen. section: an h2 in a card. */
    size: 'hero' | 'page' | 'card' | 'section';
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<svelte:element
  this={size === 'section' ? 'h2' : 'h1'}
  {...rest}
  class="title-{size}"
  >{@render children()}</svelte:element
>

<style>
  h1,
  h2 {
    margin: 0;
  }
  h1:focus {
    outline: none;
  }
  .title-hero {
    font-size: var(--fs-4xl);
    line-height: var(--lh-hero);
  }
  .title-page {
    font-size: var(--fs-3xl);
  }
  .title-card {
    font-size: var(--fs-xl);
  }
  .title-section {
    font-size: var(--fs-lg);
  }
  @media (max-width: 639px) {
    .title-hero {
      font-size: var(--fs-3xl);
    }
    .title-page {
      font-size: var(--fs-2xl);
    }
  }
</style>
