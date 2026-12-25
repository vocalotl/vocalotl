<script lang="ts">
  // A table of values: small type, a quiet head in capitals and a hairline under every row. A cell with class `r` is a
  // number set to the right; a head with class `wrap` may take two lines.
  import type { Snippet } from 'svelte';
  let {
    el = $bindable(),
    children,
    ...rest
  }: {
    /** The table, to measure it. */
    el?: HTMLTableElement;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<table {...rest} class="data-table" bind:this={el}>
  {@render children()}
</table>

<style>
  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  .data-table :global(th) {
    padding: var(--sp-2) var(--sp-1);
    border-bottom: 1px solid var(--border);
    color: var(--text-muted);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: var(--tracking-label);
    text-align: left;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .data-table :global(th.wrap) {
    white-space: normal;
  }
  .data-table :global(td) {
    padding: var(--sp-2) var(--sp-1); /* narrow sides: every column has to fit a wide screen in wide fonts too */
    border-bottom: 1px solid var(--border);
    font-variant-numeric: tabular-nums;
    vertical-align: middle;
    white-space: nowrap;
  }
  .data-table :global(:is(th, td):first-child) {
    padding-left: var(--sp-4);
  }
  .data-table :global(:is(th, td):last-child) {
    padding-right: var(--sp-4);
  }
  .data-table :global(:is(th, td).r) {
    text-align: right;
  }
</style>
