<script lang="ts">
  // The icon of one verdict on a tile: the shape says it. `clear`: something changed; `dashed`: nothing was compared.
  import type { Component } from 'svelte';
  let {
    icon: Icon,
    size = 40,
    clear = false,
    dashed = false,
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    /** The tile's side in px. */
    size?: number;
    clear?: boolean;
    dashed?: boolean;
  } = $props();
</script>

<span class="verdict-mark" class:clear class:dashed style:--sz="{size}px">
  <Icon size={20} aria-hidden="true" />
</span>

<style>
  .verdict-mark {
    display: grid;
    place-items: center;
    width: var(--sz);
    height: var(--sz);
    border-radius: var(--r-md);
    flex: none;
    background: var(--surface-2);
    color: var(--text-muted);
  }
  .clear {
    background: var(--accent-soft);
    color: var(--accent-link);
  }
  .dashed {
    border: 1.5px dashed var(--border-strong);
  }
</style>
