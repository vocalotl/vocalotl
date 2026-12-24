<script lang="ts">
  // One part of a comparison: its mark, what happened, and the numbers or the reason.
  import type { Snippet } from 'svelte';
  let {
    mark,
    note,
    wide = false,
    children,
    ...rest
  }: {
    /** A 28 px mark, or two small ones. */
    mark: Snippet;
    note?: string;
    /** It takes both value columns. */
    wide?: boolean;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<div {...rest} class={['compare-row', wide && 'wide']}>
  {@render mark()}
  <span>{@render children()}</span>
  {#if note}
    <span class="note">{note}</span>
  {/if}
</div>

<style>
  .compare-row {
    display: flex;
    align-items: baseline;
    gap: var(--sp-2);
    flex-wrap: wrap;
  }
  /* "Not compared · reason" is one line on wider screens (session-claim-nocomp-1440) */
  .wide {
    grid-column: span 2;
  }
  .note {
    color: var(--text-muted);
  }
  .compare-row :global(b) {
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 639px) {
    .note {
      --mark: 28px;
      flex-basis: 100%;
      /* under the words, past the 28 px mark and its gap (session-claim-nocomp-390) */
      padding-left: calc(var(--mark) + var(--sp-2));
    }
    .wide {
      grid-column: auto;
    }
  }
</style>
