<script lang="ts">
  // A line of a list in a card: icon, name, a word on it, and at the end the control that belongs to it. On a phone the
  // control goes under the words, except what is `short`. Without an icon it goes on with the row above. With `href` it is the
  // way on at the foot of a card: one link with a chevron, under a hairline. With `href` and `list` the whole row of a list
  // is the link, with its chevron, and its words keep the size of the text.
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
    href,
    list = false,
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
    href?: string;
    list?: boolean;
    class?: string;
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

{#if href && list}
  <a {...rest} {href} class={['ds-row', 'link', cls]}>
    <span class="ico">
      {#if Icon}
        <Icon size={20} aria-hidden="true" />
      {/if}
    </span>
    <div class="words">
      {#if words}
        {@render words()}
      {:else}
        <b>{title}</b>
        <span>{text}</span>
      {/if}
    </div>
    <span class="chev"><ChevronRight size={20} aria-hidden="true" /></span>
  </a>
{:else if href}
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
      cls,
    ]}
  >
    <span class="ico">
      {#if Icon}
        <Icon size={20} aria-hidden="true" />
      {/if}
    </span>
    <div class="words">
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
    </div>
    {#if children}
      <div class="end">{@render children()}</div>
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
  .link {
    padding-block: var(--sp-4);
    color: var(--text);
    text-decoration: none;
  }
  .link:hover {
    background: var(--surface-2);
  }
  .link:focus-visible {
    outline-offset: calc(-1 * var(--sp-1));
  }
  .link .ico {
    align-self: flex-start;
  }
  .link .words {
    display: grid;
    gap: calc(var(--sp-1) / 2);
  }
  .link .words > :global(span) {
    font-size: inherit;
    color: inherit;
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
    .link {
      flex-wrap: nowrap;
      align-items: center;
      gap: var(--sp-3);
      padding: var(--sp-4);
    }
    .link .words {
      min-width: 0;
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
    .link {
      flex-wrap: nowrap;
    }
  }
  /* in a list that is a size container: the picture of a link row makes room for its words a little earlier */
  @container (max-width: 16rem) {
    .link .ico {
      display: none;
    }
  }
</style>
