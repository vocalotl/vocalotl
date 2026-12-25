<script lang="ts">
  // Card: surface, radius 16, elevation 1. With `href` the whole card is one link and lifts on hover. `as="section"` with
  // `aria-labelledby` makes it a landmark; `class` adds the page's own layout. `float`: it lies over the page, as a panel
  // that opens. `inset`: a flat tinted line inside a card.
  import type { Snippet } from 'svelte';
  let {
    href,
    as = 'div',
    lift = false,
    cover,
    pad = 'normal',
    edge = false,
    tint = false,
    float = false,
    inset = false,
    class: cls,
    children,
    ...rest
  }: {
    href?: string;
    as?: 'div' | 'section';
    /** The card has one main link or button inside it, with class `card-cover`: its target is the whole card, which lifts. */
    lift?: boolean;
    /** The card's one main link, drawn here: it needs `lift`, and its name says where it goes. */
    cover?: { href: string; label: string };
    /** normal: 20 px, 16 on a phone. none: rows that reach the edges. row: one line. line: one line with a button. even: 20 on a phone too. list: rows with a padding of their own. wide: a message in
     *  the middle of a page. tall: an empty state. hero: the first card of Home. */
    pad?:
      | 'normal'
      | 'none'
      | 'row'
      | 'line'
      | 'even'
      | 'list'
      | 'wide'
      | 'tall'
      | 'hero';
    /** A pale accent ground: what to do today. */
    tint?: boolean;
    /** A heavier edge and no shadow: what is not known. */
    edge?: boolean;
    float?: boolean;
    inset?: boolean;
    class?: string;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

{#if href}
  <a {href} {...rest} class={['card pressable link', `pad-${pad}`, cls]}
    >{@render children()}</a
  >
{:else}
  <svelte:element
    this={as}
    {...rest}
    class={[
      'card',
      lift && 'lift',
      edge && 'edge',
      tint && 'tint',
      float && 'float',
      inset && 'inset',
      `pad-${pad}`,
      cls,
    ]}
  >
    {#if cover}
      <a class="card-cover" href={cover.href} aria-label={cover.label}></a>
    {/if}
    {@render children()}</svelte:element
  >
{/if}

<style>
  .edge {
    border: 2px solid var(--border-strong);
    box-shadow: none;
  }
  .tint {
    background: var(--accent-tint);
  }
  .pad-hero {
    padding: var(--sp-6) var(--sp-8);
  }
  .pad-none {
    padding: 0;
    overflow: hidden;
  }
  .pad-row {
    padding: var(--sp-3) var(--sp-5);
  }
  .pad-line,
  .pad-list {
    position: relative;
  }
  .pad-line {
    padding: var(--sp-4) var(--sp-5);
  }
  .pad-even {
    padding: var(--sp-5);
  }
  .pad-list {
    padding: var(--sp-3);
  }
  .pad-wide {
    padding: var(--sp-6);
  }
  .pad-tall {
    padding: var(--sp-8) var(--sp-5);
  }
  @media (max-width: 639px) {
    .pad-hero {
      padding: var(--sp-5);
    }
    .pad-line {
      padding: var(--sp-3);
    }
  }
  .float {
    box-shadow: var(--elev-3);
  }
  .inset {
    border: 0;
    border-radius: var(--r-md);
    background: var(--surface-2);
    box-shadow: none;
    padding: 0 var(--sp-3);
  }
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
  /* a button that shrinks while pressed would hold its cover inside itself, and the click would be lost */
  .lift :global(.card-cover.card-cover:active) {
    transform: none;
  }
  .lift :global(.card-cover:focus-visible) {
    outline: none;
  }
  .lift :global(.card-cover:focus-visible)::after {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
</style>
