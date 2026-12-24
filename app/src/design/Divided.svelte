<script lang="ts">
  // Things one under another with a hairline between them; `first`: over the first one too, to part it from what is above.
  import type { Snippet } from 'svelte';
  let {
    class: cls,
    first = false,
    children,
    ...rest
  }: {
    class?: string;
    first?: boolean;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<div {...rest} class={['divided', first && 'first', cls]}>
  {@render children()}
</div>

<style>
  .divided {
    display: flex;
    flex-direction: column;
  }
  .divided > :global(* + *),
  .first > :global(*) {
    border-top: 1px solid var(--border);
  }
</style>
