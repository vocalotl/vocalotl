<script lang="ts">
  // Things one under another with a hairline between them.
  import type { Snippet } from 'svelte';
  let {
    class: cls,
    children,
    ...rest
  }: { class?: string; children: Snippet; [k: string]: unknown } = $props();
</script>

<div {...rest} class={['divided', cls]}>{@render children()}</div>

<style>
  .divided {
    display: flex;
    flex-direction: column;
  }
  .divided > :global(* + *) {
    border-top: 1px solid var(--border);
  }
</style>
