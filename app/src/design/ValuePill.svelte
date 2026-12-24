<script lang="ts">
  // A short value in a rounded box: the note name next to a pitch, the numbers of a session row.
  import type { Snippet } from 'svelte';
  let {
    class: cls,
    children,
    ...rest
  }: { class?: string; children: Snippet; [k: string]: unknown } = $props();
</script>

<span {...rest} class={['pillval', cls]}>{@render children()}</span>

<style>
  .pillval {
    display: inline-flex;
    align-items: center;
    min-height: 26px;
    padding: 0 var(--sp-2);
    border-radius: var(--r-sm);
    background: var(--surface-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
</style>
