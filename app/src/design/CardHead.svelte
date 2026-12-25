<script lang="ts">
  // The header row of a card: icon, title, then what belongs to the title (`children`) and, at the right edge, `end`.
  import type { Component, Snippet } from 'svelte';
  let {
    icon: Icon,
    title,
    id,
    level = 2,
    iconSize = 20,
    gap = 3,
    wrap,
    children,
    end,
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    title: string;
    /** For the card's `aria-labelledby`. */
    id?: string;
    level?: 2 | 3;
    iconSize?: 16 | 20;
    /** Space under the row, as a step of the spacing scale. */
    gap?: 0 | 1 | 2 | 3;
    /** What does not fit goes under the title: always, never, or (left out) with large text. */
    wrap?: boolean;
    children?: Snippet;
    end?: Snippet;
  } = $props();
</script>

<div class="card-head gap{gap}" class:wrap class:keep={wrap === false}>
  <span class={['ico', `i${iconSize}`]}
    ><Icon size={iconSize} aria-hidden="true"
  /></span>
  <svelte:element this={`h${level}`} {id} class="title">{title}</svelte:element>
  {@render children?.()}
  {#if end}
    <span class="spacer"></span>
    {@render end()}
  {/if}
</div>

<style>
  .card-head {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    container-type: inline-size;
  }
  .wrap {
    flex-wrap: wrap;
  }
  .gap1 {
    margin-bottom: var(--sp-1);
  }
  .gap2 {
    margin-bottom: var(--sp-2);
  }
  .gap3 {
    margin-bottom: var(--sp-3);
  }
  .title {
    margin: 0;
    font-size: var(--fs-md);
  }
  .ico {
    display: grid;
    color: var(--text-muted);
  }
  /* grows with the text as far as the row has room: never under 20 px (16), never so much that a long word of the title
   * is pushed off a narrow card */
  .ico > :global(svg.lucide) {
    flex: none;
    width: min(var(--icon-md), max(20px, 8cqi));
    height: min(var(--icon-md), max(20px, 8cqi));
  }
  .i16 > :global(svg.lucide) {
    width: min(var(--icon-sm), max(16px, 8cqi));
    height: min(var(--icon-sm), max(16px, 8cqi));
  }
  .spacer {
    flex: 1;
  }
  :global([data-large-text]) .card-head:not(.keep) {
    flex-wrap: wrap;
  }
</style>
