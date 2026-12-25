<script lang="ts">
  // A panel beside the page that stays while the page is used: at the right edge, or with `sheet` a bottom sheet on a
  // phone, above the tab bar. Unlike `Sheet` it is no dialog: nothing under it is shut off. Its first row is `head` (the
  // title and its buttons; a failure message takes a line of its own under them); `h3` heads a part of it.
  import type { Snippet } from 'svelte';
  let {
    sheet = false,
    open = false,
    el = $bindable(),
    height = $bindable(0),
    children,
    ...rest
  }: {
    sheet?: boolean;
    /** Something is selected: the panel has something to say. */
    open?: boolean;
    el?: HTMLElement;
    height?: number;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<aside
  {...rest}
  bind:this={el}
  bind:offsetHeight={height}
  class="side-panel"
  class:sheet
  class:open
  hidden={sheet && !open}
>
  {#if sheet}
    <span class="grab" aria-hidden="true"></span>
  {/if}
  {@render children()}
</aside>

<style>
  .side-panel {
    position: fixed;
    margin: 0; /* the page's stack rule would push a sibling down */
    z-index: var(--z-sheet);
    top: 0;
    right: 0;
    bottom: 0;
    width: var(--inspector-w);
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    padding: var(--sp-6);
    background: var(--surface);
    border-left: 1px solid var(--border);
    box-shadow: var(--elev-2);
  }
  /* medium layout: an overlay, only while something is selected */
  @media (max-width: 1023px) {
    .side-panel:not(.open):not(.sheet) {
      display: none;
    }
  }
  .side-panel.sheet {
    z-index: calc(
      var(--z-nav) - 1
    ); /* the tab bar and its Record button stay on top of the sheet */
    top: auto;
    left: 0;
    width: auto;
    bottom: var(--tabbar-h);
    gap: var(--sp-2);
    /* the screen less the top bar, the bottom bar and a strip of map */
    max-height: calc(100dvh - var(--tabbar-h) - 2 * var(--topbar-h));
    padding: var(--sp-2) var(--sp-4) var(--sp-6); /* the last line ends clear of the raised Record button */
    border-left: 0;
    border-bottom: 1px solid var(--border);
    border-radius: var(--r-xl) var(--r-xl) 0 0;
    box-shadow: var(--elev-3);
    /* scrolling past its end leaves the page behind where it is */
    overscroll-behavior: contain;
    animation: up var(--dur-slow) var(--ease-standard);
  }
  .side-panel[hidden] {
    display: none;
  }
  @keyframes up {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }
  .side-panel > :global(*) {
    flex-shrink: 0;
  }
  .grab {
    width: 40px;
    height: 5px;
    margin: var(--sp-1) auto 0;
    border-radius: var(--r-full);
    background: var(--border-strong);
    opacity: 0.6;
  }
  .side-panel :global(h2) {
    margin: 0;
    font-size: var(--fs-md);
  }
  /* what a part comes to, in a few words */
  .side-panel :global([data-verdict]) {
    font-family: var(--font-display);
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-tight);
  }
  .side-panel :global(h3) {
    margin: 0;
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    letter-spacing: normal;
  }
</style>
