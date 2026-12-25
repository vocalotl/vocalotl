<script lang="ts">
  // More on demand: native details and summary. `box`: a section of a page. `text`: the last lines of a page, no box.
  // `line`: a few words more on the line above, with the browser's own triangle.
  // `more`: a line that shows more of a list; what it shows comes above it, so it stays at the end of the list.
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { Component, Snippet } from 'svelte';
  let {
    title,
    look = 'box',
    icon: Icon,
    tone,
    after,
    heading = false,
    near = false,
    open = $bindable(false),
    el = $bindable(),
    children,
    ...rest
  }: {
    title: string;
    look?: 'box' | 'text' | 'line' | 'more';
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    /** What the icon says: all fine, or something to look at. */
    tone?: 'ok' | 'warn';
    /** Beside the title. What does not fit goes under it. */
    after?: Snippet;
    /** The title is also a heading of the page. */
    heading?: boolean;
    /** The arrow stands by the title and not at the far end: other things share the line. */
    near?: boolean;
    open?: boolean;
    /** The element, to bring it into view. */
    el?: HTMLElement;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

{#if look === 'more'}
  {#if open}
    {@render children()}
  {/if}
  <button
    type="button"
    class="more"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    {title}
    <span class="chev"><ChevronDown size={20} aria-hidden="true" /></span>
  </button>
{:else if look === 'line'}
  <details {...rest} class="line" bind:open bind:this={el}>
    <summary>{title}</summary>
    {@render children()}
  </details>
{:else}
  <details {...rest} class={[look, near && 'near']} bind:open bind:this={el}>
    <summary class:wrap={!!after}>
      {#if Icon}
        <span class={['lead', tone]}
          ><Icon size={20} aria-hidden="true"
        /></span>
      {/if}
      {#if heading}
        <h2 class="head">{title}</h2>
      {:else}
        {title}
      {/if}
      {@render after?.()}
      <span class="chev"><ChevronDown size={20} aria-hidden="true" /></span>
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
  /* The heading takes what is left of the line, so what stands beside it stays at the end. */
  .head {
    flex: 1 1 0;
    margin: 0;
    font-size: var(--fs-md);
  }
  .line {
    font-size: var(--fs-sm);
  }
  :is(.box, .text) > summary {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    list-style: none;
    font-weight: var(--fw-semibold);
  }
  :is(.box, .text) > summary::-webkit-details-marker {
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
  .text > summary {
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
  .text .chev {
    min-width: 0;
    color: inherit;
  }
  .near > summary > .chev {
    margin-left: var(--sp-2);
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
  .more[aria-expanded="true"] .chev,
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
