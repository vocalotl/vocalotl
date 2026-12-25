<script lang="ts">
  // An icon beside words that may run over several lines: it stands at the first one. The words say what the icon does.
  import type { Component, Snippet } from 'svelte';
  let {
    icon: Icon,
    size = 'sm',
    tone,
    strong = false,
    as = 'div',
    class: cls,
    children,
    ...rest
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    /** 16, 20 and 24 px at the usual text size. */
    size?: 'sm' | 'md' | 'lg';
    /** The icon alone; without it the icon has the words' colour. */
    tone?: 'muted' | 'ok';
    strong?: boolean;
    as?: 'div' | 'p' | 'li' | 'span';
    class?: string;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<svelte:element
  this={as}
  {...rest}
  class={[
    'icontext',
    size === 'md' && 'size-md',
    size === 'lg' && 'size-lg',
    tone === 'muted' && 'quiet-icon',
    tone === 'ok' && 'ok-icon',
    strong && 'strong',
    cls,
  ]}
>
  <Icon aria-hidden="true" />
  <div>{@render children()}</div>
</svelte:element>

<style>
  .icontext {
    --side: var(--icon-sm);
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-icon);
    align-items: flex-start;
  }
  .size-md {
    --side: var(--icon-md);
  }
  .size-lg {
    --side: var(--icon-lg);
    gap: var(--sp-3);
  }
  .icontext > :global(svg.lucide) {
    flex: none;
    width: var(--side);
    height: var(--side);
    margin-top: max(0px, calc((1lh - var(--side)) / 2));
  }
  /* where the words would get too little beside the icon (large text, narrow screen), they go under it */
  .icontext > div {
    flex: 1 1 8rem;
    min-width: 0;
  }
  .quiet-icon > :global(svg.lucide) {
    color: var(--text-muted);
  }
  .ok-icon > :global(svg.lucide) {
    color: var(--ok);
  }
  .strong {
    font-weight: var(--fw-semibold);
  }
</style>
