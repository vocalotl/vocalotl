<script lang="ts">
  // One thing said in a line: an icon and the words. `warn`: the icon says that something waits or failed.
  import type { Component, Snippet } from 'svelte';
  let {
    icon: Icon,
    warn = false,
    children,
    ...rest
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    warn?: boolean;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<span {...rest} class={['line-words', warn && 'warn']}>
  <Icon size={20} aria-hidden="true" />
  <span>{@render children()}</span>
</span>

<style>
  .line-words {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-weight: var(--fw-medium);
  }
  .line-words > :global(svg.lucide) {
    flex: none;
    width: var(--icon-md);
    height: var(--icon-md);
    color: var(--text-muted);
  }
  .warn > :global(svg.lucide) {
    color: var(--warn);
  }
</style>
