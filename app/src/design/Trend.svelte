<svelte:options namespace="svg" />

<script lang="ts">
  // The lines of a chart over time: `line` joins the sessions and draws itself in, `small` is the same in a small drawing,
  // with `ghost` for a trend that is not there yet and `area` for its ranges. `guide` marks the picked moment, `zero` the
  // value the others are read against. `end` is the latest point of a small drawing. `point` holds one session's marks, which appear one after the other.
  import type { Snippet } from 'svelte';
  let {
    part,
    order = 0,
    children,
    ...rest
  }: {
    part:
      'line' | 'small' | 'ghost' | 'area' | 'guide' | 'zero' | 'end' | 'point';
    /** For `point`: how many appear before it. */
    order?: number;
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

{#if part === 'point'}
  <g {...rest} class="point" style:--i={order}>{@render children?.()}</g>
{:else if part === 'end'}
  <circle {...rest} class="end" r="5" />
{:else if part === 'guide' || part === 'zero'}
  <line {...rest} class={part} />
{:else}
  <path
    {...rest}
    class={part === 'line' ? 'trend' : part}
    pathLength={part === 'line' ? 1 : undefined}
  />
{/if}

<style>
  .trend,
  .small,
  .ghost {
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .trend {
    stroke: var(--accent-data);
    stroke-width: 2.5;
    stroke-dasharray: 1;
    animation: draw var(--dur-chart) var(--ease-standard) backwards;
  }
  .small,
  .ghost {
    stroke: var(--accent);
    stroke-width: 2;
  }
  .ghost {
    opacity: 0.3;
    stroke-dasharray: 2 6;
  }
  .area {
    fill: var(--accent);
    opacity: 0.12;
  }
  .end {
    fill: var(--accent);
    stroke: var(--surface);
    stroke-width: 2;
  }
  .guide {
    stroke: var(--text);
    stroke-opacity: 0.35;
  }
  .zero {
    stroke: var(--text-muted);
    stroke-width: 1.5;
  }
  .point {
    animation: pop var(--dur-chart) var(--ease-standard) backwards;
    animation-delay: calc(var(--i) * var(--dur-stagger));
  }
  @keyframes draw {
    from {
      stroke-dashoffset: 1;
    }
  }
  @keyframes pop {
    from {
      opacity: 0;
    }
  }
</style>
