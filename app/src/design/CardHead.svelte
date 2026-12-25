<script lang="ts">
  // The header row of a card: icon, title, then what belongs to the title (`children`) and, at the right edge, `end`.
  // `level={0}`: a name that is no heading, `semi` for a lighter one; `tall` holds the row at the height of what stands
  // beside the name.
  import type { Component, Snippet } from 'svelte';
  let {
    icon: Icon,
    title,
    id,
    level = 2,
    iconSize = 20,
    gap = 3,
    wrap,
    endWhole = false,
    under = false,
    semi = false,
    tall,
    tabindex,
    children,
    end,
  }: {
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    title: string;
    /** For the card's `aria-labelledby`. */
    id?: string;
    level?: 0 | 2 | 3;
    iconSize?: 16 | 20;
    /** Space under the row, as a step of the spacing scale. */
    gap?: 0 | 1 | 2 | 3;
    /** What does not fit goes under the title: always, never, or (left out) only where there is no room. */
    wrap?: boolean;
    /** What is at the end stays on one line; the title wraps, and the end goes under it only where both cannot. */
    endWhole?: boolean;
    /** `children` go under the title where both do not fit beside the end, which stays at the right; the title does not
     *  break for them. Without room for both they wrap like any head. */
    under?: boolean;
    semi?: boolean;
    tall?: 32 | 36;
    /** -1: the title takes the focus when the page sends it there. */
    tabindex?: -1;
    children?: Snippet;
    end?: Snippet;
  } = $props();
</script>

<div
  class={['card-head', `gap${gap}`, tall && `tall${tall}`]}
  class:wrap
  class:keep={wrap === false}
  class:whole={endWhole}
  class:under
>
  {#if Icon}
    <span class={['ico', `i${iconSize}`]}
      ><Icon size={iconSize} aria-hidden="true"
    /></span>
  {/if}
  {#snippet name()}
    <svelte:element
      this={level ? `h${level}` : 'b'}
      {id}
      {tabindex}
      class={['title', semi && 'semi']}
      >{title}</svelte:element
    >
    {@render children?.()}
  {/snippet}
  {#if under}
    <span class="with">{@render name()}</span>
  {:else}
    {@render name()}
  {/if}
  {#if end}
    <span class="last">{@render end()}</span>
  {/if}
</div>

<style>
  .card-head {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .wrap {
    flex-wrap: wrap;
  }
  .whole {
    flex-wrap: wrap;
  }
  .whole .title {
    flex: 1 1 6rem;
  }
  /* what is at the end stays together, at the right, also on a line of its own */
  .last {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: var(--sp-2);
    margin-left: auto;
  }
  .whole .last {
    white-space: nowrap;
  }
  .with {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-2);
  }
  .under {
    container-type: inline-size;
  }
  /* where there is no room for two beside each other, the head wraps like any other */
  @container (max-width: 12rem) {
    .with {
      display: contents;
    }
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
  .semi {
    font-weight: var(--fw-semibold);
  }
  .tall32 {
    min-height: 32px;
  }
  .tall36 {
    min-height: 36px;
  }
  .ico {
    display: grid;
    color: var(--text-muted);
  }
  /* grows with the text as far as the screen has room: never under 20 px (16), never so much that a long word of the title
   * is pushed off a narrow screen */
  .ico > :global(svg.lucide) {
    flex: none;
    width: min(var(--icon-md), max(20px, 6.5vw));
    height: min(var(--icon-md), max(20px, 6.5vw));
  }
  .i16 > :global(svg.lucide) {
    width: min(var(--icon-sm), max(16px, 6.5vw));
    height: min(var(--icon-sm), max(16px, 6.5vw));
  }
  /* what is at the end goes under the title only where the title's words and it cannot share the line */
  .card-head:not(.keep, .wrap, .whole) {
    flex-wrap: wrap;
  }
  .card-head:not(.keep, .wrap, .whole) .title {
    flex: 999 1 7rem;
    max-width: max-content;
  }
</style>
