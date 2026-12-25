<script lang="ts">
  // Things one under another with a hairline between them; `first`: over the first one too, to part it from what is above.
  // The one with class `here` is the one a link asked for: it has a bar at its side.
  import type { Snippet } from 'svelte';
  let {
    as = 'div',
    class: cls,
    first = false,
    children,
    ...rest
  }: {
    as?: 'div' | 'ul';
    class?: string;
    first?: boolean;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<svelte:element this={as} {...rest} class={['divided', first && 'first', cls]}
  >{@render children()}</svelte:element
>

<style>
  .divided {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .divided > :global(* + *),
  .first > :global(*) {
    border-top: 1px solid var(--border);
  }
  .divided > :global(.here) {
    border-left: 4px solid var(--accent);
    padding-left: var(--sp-3);
  }
  .divided > :global([tabindex="-1"]:focus) {
    outline: none;
  }
</style>
