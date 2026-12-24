<script lang="ts">
  // Large text in a narrow box: headings small enough that no word is cut, whatever size the screen gave them.
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();
</script>

<div class="fit">{@render children()}</div>

<style>
  .fit {
    container-type: inline-size;
    min-width: 0;
  }
  @container (max-width: 12rem) {
    .fit :global(h1) {
      font-size: var(--fs-lg) !important;
    }
    .fit :global(h2) {
      font-size: var(--fs-md) !important;
    }
  }
</style>
