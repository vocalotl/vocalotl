<script lang="ts">
  // Card: surface, radius 16, elevation 1. With `href` the whole card is one link and lifts on hover. `as="section"` with
  // `aria-labelledby` makes it a landmark; `class` adds the page's own layout.
  import type { Snippet } from 'svelte';
  let {
    href,
    as = 'div',
    lift = false,
    class: cls,
    children,
    ...rest
  }: {
    href?: string;
    as?: 'div' | 'section';
    /** The card has one main link or button inside it, with class `card-cover`: its target is the whole card, which lifts. */
    lift?: boolean;
    class?: string;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

{#if href}
  <a {href} {...rest} class={['card pressable link', cls]}
    >{@render children()}</a
  >
{:else}
  <svelte:element this={as} {...rest} class={['card', lift && 'lift', cls]}
    >{@render children()}</svelte:element
  >
{/if}

<style>
  .link {
    display: block;
    color: inherit;
    text-decoration: none;
    font-weight: inherit;
  }
  .lift {
    position: relative;
  }
  .lift:hover,
  .lift:focus-within {
    box-shadow: var(--elev-2);
  }
  @media (prefers-reduced-motion: no-preference) {
    .lift:hover {
      transform: translateY(-2px);
    }
  }
  .lift :global(.card-cover)::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: var(--r-lg);
  }
  .lift :global(.card-cover:focus-visible) {
    outline: none;
  }
  .lift :global(.card-cover:focus-visible)::after {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
</style>
