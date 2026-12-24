<script lang="ts">
  // Something to know before going on, in place. Colour never says it alone: the words do, or an icon beside them.
  import type { Component, Snippet } from 'svelte';
  let {
    kind = 'warn',
    icon: Icon,
    as = 'div',
    el = $bindable(),
    children,
    ...rest
  }: {
    kind?: 'warn' | 'info';
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    as?: 'div' | 'p' | 'li';
    /** The element, to bring it into view or give it the focus. */
    el?: HTMLElement;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<svelte:element
  this={as}
  bind:this={el}
  {...rest}
  class={['notice', kind, Icon && 'iconed']}
>
  {#if Icon}
    <span class="ico"><Icon size={24} aria-hidden="true" /></span>
    <div>{@render children()}</div>
  {:else}
    {@render children()}
  {/if}
</svelte:element>

<style>
  .notice {
    padding: var(--sp-3) var(--sp-4);
    border-left: 4px solid var(--warn);
    border-radius: var(--r-md);
    background: var(--warn-soft);
  }
  .info {
    border-left-color: var(--accent);
    background: var(--accent-soft);
  }
  .iconed {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
  }
  .ico > :global(svg.lucide) {
    flex: none;
    width: var(--icon-lg);
    height: var(--icon-lg);
  }
  .ico {
    display: grid;
    color: var(--warn);
  }
  .info .ico {
    color: var(--accent-link);
  }
</style>
