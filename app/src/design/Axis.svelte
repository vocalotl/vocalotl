<svelte:options namespace="svg" />

<script lang="ts">
  // The parts of a chart's axes, inside its svg, in the svg's units. Lines take `x1 x2 y1 y2`, words `x`, `y` and
  // `text-anchor`: `grid` and `rule` are gridlines (the rule is the darker one of the charts over time), `track` is the
  // line a value sits on, `tick` a number at it (`strong` for the name of a mark), `name` what an axis or a mark is, and
  // `note` the same over the data (`thin`: with a slimmer edge), `say` a sentence over an empty
  // chart and `base` the line under a plot. `aim`: the name of what you aim at.
  // `fixed`: the drawing keeps its size, so its words do too and do not run into each other when the text is large.
  import type { Snippet } from 'svelte';
  let {
    part,
    strong = false,
    thin = false,
    fixed = false,
    x,
    y,
    x1,
    y1,
    x2,
    y2,
    'text-anchor': anchor,
    'dominant-baseline': baseline,
    transform,
    aim = false,
    children,
    ...rest
  }: {
    part: 'grid' | 'rule' | 'track' | 'base' | 'tick' | 'name' | 'note' | 'say';
    strong?: boolean;
    /** A track in a small drawing; a note with a slimmer edge. */
    thin?: boolean;
    fixed?: boolean;
    /** Where it is drawn. These are set one by one: a plot that is dragged moves them every frame, and a spread of
     *  other attributes would be gone through again each time. */
    x?: number | string;
    y?: number | string;
    x1?: number | string;
    y1?: number | string;
    x2?: number | string;
    y2?: number | string;
    'text-anchor'?: 'start' | 'middle' | 'end';
    'dominant-baseline'?: string;
    transform?: string;
    aim?: boolean;
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
  const words = $derived([
    part,
    strong && 'strong',
    thin && 'thin',
    aim && 'aim',
    fixed && 'fixed',
  ]);
</script>

{#if part === 'grid' || part === 'rule' || part === 'track' || part === 'base'}
  {#if Object.keys(rest).length}
    <line
      {...rest}
      {x1}
      {y1}
      {x2}
      {y2}
      {transform}
      class={[part, thin && 'thin']}
    />
  {:else}
    <line {x1} {y1} {x2} {y2} {transform} class={[part, thin && 'thin']} />
  {/if}
{:else if Object.keys(rest).length}
  <text
    {...rest}
    {x}
    {y}
    text-anchor={anchor}
    dominant-baseline={baseline}
    {transform}
    class={words}
    >{@render children?.()}</text
  >
{:else}
  <text
    {x}
    {y}
    text-anchor={anchor}
    dominant-baseline={baseline}
    {transform}
    class={words}
    >{@render children?.()}</text
  >
{/if}

<style>
  .grid {
    stroke: var(--grid);
  }
  .rule {
    stroke: var(--border);
  }
  .base {
    stroke: var(--axis);
  }
  .track {
    stroke: var(--axis);
    stroke-width: 4;
    stroke-linecap: round;
  }
  .thin {
    stroke-width: 3;
  }
  text {
    font-family: var(--font-sans);
    font-size: var(--fs-xs);
    fill: var(--text-muted);
  }
  .fixed {
    font-size: var(--fs-chart);
  }
  .strong,
  .name,
  .note {
    font-weight: var(--fw-semibold);
  }
  .name,
  .note {
    fill: var(--text);
  }
  .aim {
    fill: var(--accent-link);
  }
  .note {
    paint-order: stroke;
    stroke: var(--surface);
    stroke-width: 4px;
    stroke-linejoin: round;
  }
  .note.thin {
    stroke-width: 3px;
  }
  .say {
    font-size: var(--fs-chart-lg);
    fill: var(--text);
  }
</style>
