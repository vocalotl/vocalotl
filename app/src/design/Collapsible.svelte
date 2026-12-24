<script lang="ts">
  // More on demand: native details and summary. `box`: a section of a page. `plain`: the last lines of a page, no box.
  // `line`: a few words more on the line above, with the browser's own triangle.
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { Component, Snippet } from 'svelte';
  let {
    title,
    look = 'box',
    icon: Icon,
    tone,
    after,
    open = $bindable(false),
    el = $bindable(),
    children,
    ...rest
  }: {
    title: string;
    look?: 'box' | 'plain' | 'line';
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    /** What the icon says: all fine, or something to look at. */
    tone?: 'ok' | 'warn';
    /** Beside the title. What does not fit goes under it. */
    after?: Snippet;
    open?: boolean;
    /** The element, to bring it into view. */
    el?: HTMLElement;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

{#if look === 'line'}
  <details {...rest} class="line" bind:open bind:this={el}>
    <summary>{title}</summary>
    {@render children()}
  </details>
{:else}
  <details {...rest} class={look} bind:open bind:this={el}>
    <summary class:wrap={!!after}>
      {#if Icon}
        <span class={['lead', tone]}
          ><Icon size={20} aria-hidden="true"
        /></span>
      {/if}
      {title}
      {@render after?.()}
      <span class="chev"
        ><ChevronDown size={look === 'plain' ? 18 : 20} aria-hidden="true"
      /></span>
    </summary>
    <div class="body">{@render children()}</div>
  </details>
{/if}

<style>
  .box {
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--surface);
  }
  .line {
    font-size: var(--fs-sm);
  }
  :is(.box, .plain) > summary {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    list-style: none;
    font-weight: var(--fw-semibold);
  }
  :is(.box, .plain) > summary::-webkit-details-marker {
    display: none;
  }
  .box > summary {
    min-height: 52px;
    padding: 0 var(--sp-4);
    border-radius: var(--r-lg);
  }
  .box > .wrap {
    flex-wrap: wrap;
    row-gap: var(--sp-1);
    padding-block: var(--sp-2);
  }
  .box > summary:hover {
    background: var(--surface-2);
  }
  .plain > summary {
    gap: 0;
    min-height: var(--touch);
  }
  .lead,
  .chev {
    display: inline-flex;
    color: var(--text-muted);
  }
  .ok {
    color: var(--ok);
  }
  .warn {
    color: var(--warn);
  }
  .chev {
    margin-left: auto;
    transition: transform var(--dur-base) var(--ease-standard);
  }
  .plain .chev {
    min-width: 0;
    color: inherit;
  }
  [open] > summary > .chev {
    transform: rotate(180deg);
  }
  .box > .body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: 0 var(--sp-4) var(--sp-4);
  }
</style>
