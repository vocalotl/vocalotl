<script lang="ts">
  // A line of a list in a card: icon, name, a word on it, and at the end the control that belongs to it. On a phone the
  // control goes under the words, except what is `short`. Without an icon it goes on with the row above. With `href` it is the
  // way on at the foot of a card: one link with a chevron, under a hairline. With `link` the whole row opens one thing:
  // its words are the link, a chevron closes it, and it is washed when pointed at or `selected`. Its own controls stay
  // pressable above the link, and what does not fit beside the words takes a second line.
  import type { Component, Snippet } from 'svelte';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import IconBadge from './IconBadge.svelte';
  let {
    icon: Icon,
    title,
    text,
    words,
    as = 'div',
    danger = false,
    dim = false,
    short = false,
    flush = false,
    href,
    link,
    picture,
    selected = false,
    class: cls,
    children,
    ...rest
  }: {
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    title?: string;
    text?: string;
    /** In place of `title` and `text`: a `b` and `span`s that need more than words. */
    words?: Snippet;
    as?: 'div' | 'li';
    danger?: boolean;
    /** Its control has nothing to act on. */
    dim?: boolean;
    /** The name and the control stay on one line. */
    short?: boolean;
    /** Its box already has the space at the sides. */
    flush?: boolean;
    href?: string;
    link?: {
      href: string;
      label: string;
      onclick?: () => void;
      testid?: string;
    };
    /** In place of the icon's square: a small drawing or a control of its own, such as a play button. */
    picture?: Snippet;
    selected?: boolean;
    class?: string;
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

{#if href}
  <div class="cut"></div>
  <a {...rest} {href} class={['way', cls]}>
    {#if Icon}
      <IconBadge icon={Icon} name="way" tile="accent" />
    {/if}
    {title}
    <span class="chev"><ChevronRight size={20} aria-hidden="true" /></span>
  </a>
{:else}
  <svelte:element
    this={as}
    {...rest}
    class={[
      'ds-row',
      danger && 'danger',
      dim && 'dim',
      short && 'short',
      flush && 'flush',
      link && 'linked',
      selected && 'is-hover',
      cls,
    ]}
  >
    {#if picture}
      {@render picture()}
    {:else}
      <span class="ico">
        {#if Icon}
          <Icon size={20} aria-hidden="true" />
        {/if}
      </span>
    {/if}
    <!-- it takes a click only as a link -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <svelte:element
      this={link ? 'a' : 'div'}
      class="words"
      href={link?.href}
      onclick={link?.onclick}
      aria-label={link?.label}
      data-testid={link?.testid}
    >
      {#if words}
        {@render words()}
      {:else}
        {#if title}
          <b>{title}</b>
        {/if}
        {#if text}
          <span>{text}</span>
        {/if}
      {/if}
    </svelte:element>
    {#if children || link}
      <div class="end">
        {@render children?.()}
        {#if link}
          <span class="go"><ChevronRight size={20} aria-hidden="true" /></span>
        {/if}
      </div>
    {/if}
  </svelte:element>
{/if}

<style>
  .cut {
    height: 1px;
    margin-bottom: var(--sp-2);
    background: var(--border);
  }
  /* above a card's cover link */
  .way {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: 56px;
    margin: 0 calc(-1 * var(--sp-3)) calc(-1 * var(--sp-2));
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    color: var(--text);
    font-weight: var(--fw-semibold);
    text-decoration: none;
  }
  .way:hover {
    background: var(--surface-2);
  }
  .way:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }
  .chev {
    display: grid;
    margin-left: auto;
    color: var(--text-muted);
  }
  .ds-row {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
    padding: var(--sp-3) var(--sp-5);
    min-height: 64px;
  }
  :global(.ds-row) + .ds-row {
    border-top: 1px solid var(--border);
  }
  .dim {
    opacity: 0.6;
  }
  .ico {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: var(--r-sm);
    background: var(--surface-2);
    color: var(--text-muted);
    flex: none;
  }
  .ds-row.flush {
    gap: var(--sp-3);
    padding-inline: var(--sp-1);
  }
  .danger .ico {
    background: var(--danger-soft);
    color: var(--danger);
  }
  .words {
    flex: 1;
    min-width: 0;
  }
  .words > :global(:is(b, span)) {
    display: block;
  }
  .words > :global(span) {
    font-size: var(--fs-sm);
    color: var(--text-muted);
  }
  .end {
    display: flex;
    min-width: 0;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--sp-2);
  }
  @media (max-width: 639px) {
    .ds-row {
      flex-wrap: wrap;
      align-items: flex-start;
      padding: var(--sp-3) var(--sp-4);
    }
    .words {
      min-width: calc(100% - 52px);
    }
    .end {
      justify-content: flex-start;
      margin-left: 52px;
    }
    .short {
      flex-wrap: nowrap;
      align-items: center;
    }
    .short .words {
      min-width: 0;
    }
    .short .end {
      margin-left: 0;
    }
  }
  .linked {
    position: relative;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3);
    min-height: 60px;
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    transition: background var(--dur-instant);
  }
  .linked:hover,
  .linked.is-hover {
    background: var(--surface-2);
  }
  .linked:hover :global(.badge.num),
  .linked.is-hover :global(.badge.num) {
    background: transparent;
  }
  .linked .words {
    flex: none;
    /* in one column down the list, and beside its picture while that fits */
    min-width: min(6rem, 100% - 4rem);
    color: inherit;
    font-weight: inherit;
    text-decoration: none;
  }
  .linked .words > :global(b) {
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .linked .words > :global(span) {
    font-size: var(--fs-xs);
  }
  .linked a.words::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }
  .linked a.words:focus-visible {
    outline: none;
  }
  .linked:has(a.words:focus-visible) {
    outline: 2px solid var(--focus-ring);
    outline-offset: -2px;
  }
  .linked .end {
    flex: 1 0 auto;
    max-width: 100%;
    gap: var(--sp-3);
    margin: 0;
  }
  .linked .end :global(button) {
    position: relative;
    z-index: 1;
    margin-block: calc(var(--sp-2) * -1);
  }
  .go {
    display: inline-flex;
    flex: none;
    color: var(--text-muted);
  }
  .linked:hover .go,
  .linked.is-hover .go {
    color: var(--text);
  }
  @media (max-width: 639px) {
    .linked,
    .linked .end {
      gap: var(--sp-2);
    }
  }
  /* large text on a narrow screen, in a list that is a size container: the words take the row, so none is cut */
  @container (max-width: 12rem) {
    .ico {
      display: none;
    }
    .short {
      flex-wrap: wrap;
    }
    .short .words {
      min-width: 100%;
    }
    /* a row that opens one thing keeps its picture beside its words: it reaches further into the card instead */
    .linked {
      margin-inline: calc(var(--sp-2) * -1);
      padding-inline: var(--sp-1);
    }
  }
</style>
