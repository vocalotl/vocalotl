<script lang="ts">
  // The head of a page: its one h1, a short line beside it, and at the right edge what acts on the whole page.
  import type { Snippet } from 'svelte';
  let {
    title,
    sub,
    children,
  }: { title: string; sub?: string; children?: Snippet } = $props();
</script>

<header class="pagehead" class:acts={!!children}>
  <h1>{title}</h1>
  {#if sub}
    <span class="sub">{sub}</span>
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
    .gap {
      display: none;
    }
  }
</style>
