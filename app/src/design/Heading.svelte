<script lang="ts">
  // A heading without an icon (with one: CardHead). It has no margin; the screen places it.
  import type { Snippet } from 'svelte';
  let {
    level = 2,
    size = 'card',
    class: cls,
    children,
    ...rest
  }: {
    level?: 2 | 3;
    /** card: the head of a card. sub: the same, smaller, on a page of many short cards. item: one thing in a card. minor: a
     *  word above a few lines. group: the small capitals over a card of rows. */
    size?: 'card' | 'sub' | 'item' | 'minor' | 'group';
    class?: string;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<svelte:element
  this={`h${level}`}
  {...rest}
  class={[
    'heading',
    size === 'card' && 'h-card',
    size === 'sub' && 'h-sub',
    size === 'item' && 'h-item',
    size === 'minor' && 'h-minor',
    size === 'group' && 'h-group',
    cls,
  ]}
  >{@render children()}</svelte:element
>

<style>
  .heading {
    margin: 0;
  }
  .h-card {
    font-size: var(--fs-lg);
    line-height: var(--lh-tight);
  }
  .h-sub {
    font-size: var(--fs-md);
  }
  .h-item {
    font-family: var(--font-sans);
    font-size: var(--fs-md);
    letter-spacing: normal;
  }
  .h-minor {
    font-size: var(--fs-sm);
  }
  .h-group {
    color: var(--text-muted);
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-transform: uppercase;
    letter-spacing: var(--tracking-label);
  }
</style>
