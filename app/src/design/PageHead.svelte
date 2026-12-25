<script lang="ts">
  // The head of a page: its one h1, a short line beside it, and at the right edge what acts on the whole page.
  import type { Snippet } from 'svelte';
  let {
    title,
    sub,
    compact = false,
    subTestid,
    children,
  }: {
    title: string;
    sub?: string;
    /** On a phone the head is one short row: a smaller title and no line beside it. */
    compact?: boolean;
    subTestid?: string;
    children?: Snippet;
  } = $props();
</script>

<header class="pagehead" class:compact class:acts={!!children}>
  <h1>{title}</h1>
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
  h1 {
    margin: 0;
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
