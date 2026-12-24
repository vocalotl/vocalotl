<script lang="ts">
  // The box beside a picked point of a chart. `open` says what opens the point's session, in its last line.
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import type { Snippet } from 'svelte';
  let {
    x,
    y,
    above = false,
    width = $bindable(0),
    open,
    children,
    ...rest
  }: {
    x: number;
    y: number;
    /** `y` is its lower edge. */
    above?: boolean;
    width?: number;
    open?: string;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<div
  {...rest}
  class="chart-tip"
  class:above
  style:left="{x}px"
  style:top="{y}px"
  bind:clientWidth={width}
>
  {@render children()}
  {#if open}
    <div class="open">
      <ChevronRight size={16} aria-hidden="true" />Open session<kbd>{open}</kbd>
    </div>
  {/if}
</div>

<style>
  .chart-tip {
    position: absolute;
    z-index: var(--z-tooltip);
    width: max-content;
    max-width: min(17rem, 70vw);
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--border);
    border-radius: var(--r-sm);
    background: var(--surface);
    box-shadow: var(--elev-2);
    font-size: var(--fs-sm);
    pointer-events: none;
    animation: fade var(--dur-fast) var(--ease-standard);
  }
  .above {
    transform: translateY(-100%);
  }
  .open {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
    margin-top: var(--sp-2);
    padding-top: var(--sp-2);
    border-top: 1px solid var(--border);
    color: var(--accent-link);
    font-weight: var(--fw-semibold);
    font-size: var(--fs-xs);
    white-space: nowrap;
  }
  kbd {
    margin-left: auto;
    padding-left: var(--sp-4);
    font: inherit;
    font-weight: var(--fw-medium);
    color: var(--text-muted);
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
</style>
