<script lang="ts">
  // What the marks of a chart mean: `li` elements with a `Mark` and its word. `size`, `gap` and `near` are steps of the
  // type and the spacing scale (between two entries, and between a mark and its word).
  import type { Snippet } from 'svelte';
  let {
    size = 'sm',
    gap = 4,
    near = 'icon',
    above = 0,
    close = false,
    children,
    ...rest
  }: {
    size?: 'sm' | 'xs';
    gap?: 3 | 4;
    near?: 1 | 2 | 'icon';
    /** Space over it. */
    above?: 0 | 2 | 4;
    /** Its lines, when it takes more than one, lie close. */
    close?: boolean;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<ul
  {...rest}
  class="legend {size} near-{near}"
  class:tight={gap === 3}
  class:above2={above === 2}
  class:above4={above === 4}
  class:close
>
  {@render children()}
</ul>

<style>
  .legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
    color: var(--text-muted);
  }
  .sm {
    font-size: var(--fs-sm);
  }
  .xs {
    font-size: var(--fs-xs);
  }
  .tight {
    gap: var(--sp-3);
  }
  .close {
    row-gap: var(--sp-1);
  }
  .above2 {
    margin-top: var(--sp-2);
  }
  .above4 {
    margin-top: var(--sp-4);
  }
  .legend > :global(li) {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
  }
  .near-1 > :global(li) {
    gap: var(--sp-1);
  }
  .near-2 > :global(li) {
    gap: var(--sp-2);
  }
</style>
