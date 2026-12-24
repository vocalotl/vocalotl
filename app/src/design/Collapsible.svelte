<script lang="ts">
  // Collapsible section: native details/summary, chevron turns 180 degrees, height eases (220 ms in, 180 ms out).
  // Plain: a line that shows more of a list; what it shows comes above it, so it stays at the end of the list.
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { Component, Snippet } from 'svelte';
  let {
    title,
    icon: Icon,
    open = $bindable(false),
    plain = false,
    openTitle,
    children,
  }: {
    title: string;
    plain?: boolean;
    /** Plain: what the line says while open. */
    openTitle?: string;
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    open?: boolean;
    children: Snippet;
  } = $props();
</script>

{#if plain}
  {#if open}
    {@render children()}
  {/if}
  <button
    type="button"
    class="more"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    {open ? (openTitle ?? title) : title}
    <span class="chev"><ChevronDown size={20} aria-hidden="true" /></span>
  </button>
{:else}
  <details class="disc" bind:open>
    <summary>
      {#if Icon}
        <span class="lead"><Icon size={20} aria-hidden="true" /></span>
      {/if}
      {title}
      <span class="chev"><ChevronDown size={20} aria-hidden="true" /></span>
    </summary>
    <div class="body">{@render children()}</div>
  </details>
{/if}

<style>
  .disc {
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--surface);
  }
  summary {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: 52px;
    padding: 0 var(--sp-4);
    border-radius: var(--r-lg);
    cursor: pointer;
    font-weight: var(--fw-semibold);
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary:hover {
    background: var(--surface-2);
  }
  .lead {
    display: inline-flex;
    color: var(--text-muted);
  }
  .chev {
    display: inline-flex;
    margin-left: auto;
    color: var(--text-muted);
    transition: transform var(--dur-base) var(--ease-standard);
  }
  .more {
    display: flex;
    align-items: center;
    width: calc(100% + 2 * var(--sp-2));
    min-height: var(--touch);
    margin: 0 calc(-1 * var(--sp-2));
    padding: 0 var(--sp-2);
    border: 0;
    border-radius: var(--r-md);
    background: none;
    color: var(--text);
    font-family: inherit;
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-align: left;
    cursor: pointer;
  }
  .more:hover {
    background: var(--surface-2);
  }
  .disc[open] .chev,
  .more[aria-expanded="true"] .chev {
    transform: rotate(180deg);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: 0 var(--sp-4) var(--sp-4);
  }
</style>
