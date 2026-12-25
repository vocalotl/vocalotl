<script lang="ts">
  // The head of a page: the way back above, its one h1, a pill or a short line beside it, and at the right edge what acts on
  // the whole page. With `el` the heading can be given the focus.
  import type { Snippet } from 'svelte';
  import TextLink from './TextLink.svelte';
  let {
    title,
    sub,
    back,
    beside,
    el = $bindable(),
    compact = false,
    subTestid,
    children,
  }: {
    title: string;
    sub?: string;
    back?: { href: string; label: string; testid?: string };
    beside?: Snippet;
    el?: HTMLElement;
    /** On a phone the head is one short row: a smaller title and no line beside it. */
    compact?: boolean;
    subTestid?: string;
    children?: Snippet;
  } = $props();
</script>

<header
  class="pagehead"
  class:compact
  class:acts={!!children || !!beside}
  class:tight={!!beside}
>
  {#if back}
    <div class="up">
      <TextLink kind="back" href={back.href} data-testid={back.testid}
        >{back.label}</TextLink
      >
    </div>
  {/if}
  <h1 tabindex="-1" bind:this={el}>{title}</h1>
  {@render beside?.()}
  {#if sub}
    <span class="sub" data-testid={subTestid}>{sub}</span>
  {/if}
  {#if children}
    <span class="gap"></span>
    {@render children()}
  {/if}
</header>

<style>
  .pagehead {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-4);
  }
  .acts {
    align-items: center;
  }
  .pagehead > :global(.badge) {
    max-width: 100%;
    white-space: normal;
  }
  .tight {
    column-gap: var(--sp-3);
  }
  h1 {
    margin: 0;
  }
  /* a long title may shrink to wrap; the short row of a phone keeps its word whole */
  .pagehead:not(.compact) h1 {
    min-width: 0;
  }
  h1:focus {
    outline: none;
  }
  .up {
    flex-basis: 100%;
    margin-bottom: calc(var(--sp-1) - var(--sp-4));
  }
  .sub {
    color: var(--text-muted);
    font-size: var(--fs-sm);
  }
  .gap {
    flex: 1;
  }
  @media (max-width: 639px) {
    .pagehead {
      gap: var(--sp-3);
    }
    .up {
      margin-bottom: calc(var(--sp-1) - var(--sp-3));
    }
    .gap,
    .compact .sub {
      display: none;
    }
    .compact {
      flex-wrap: nowrap;
    }
    .compact h1 {
      font-size: var(--fs-xl);
    }
  }
</style>
