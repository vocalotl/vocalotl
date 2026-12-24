<script lang="ts">
  // A quiet line about the thing it sits in: an icon and a few words, with what matters in bold.
  import type { Component, Snippet } from 'svelte';
  let {
    icon: Icon,
    children,
    ...rest
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<div {...rest} class="note">
  <Icon size={16} aria-hidden="true" />{@render children()}
</div>

<style>
  .note {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    color: var(--text-muted);
    font-size: var(--fs-sm);
  }
  .note :global(b) {
    color: var(--text);
  }
</style>
