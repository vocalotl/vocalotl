<svelte:options namespace="svg" />

<script lang="ts">
  // The parts of a chart's axes, inside its svg, in the svg's units. Lines take `x1 x2 y1 y2`, words `x`, `y` and
  // `text-anchor`: `grid` and `rule` are gridlines (the rule is the darker one of the charts over time), `track` is the
  // line a value sits on, `tick` a number at it (`strong` for the name of a mark), `name` what an axis or a mark is, and
  // `note` the same over the data. `aim`: the name of what you aim at.
  // `fixed`: the drawing keeps its size, so its words do too and do not run into each other when the text is large.
  import type { Snippet } from 'svelte';
  let {
    part,
    strong = false,
    thin = false,
    fixed = false,
    aim = false,
    children,
    ...rest
  }: {
    part: 'grid' | 'rule' | 'track' | 'tick' | 'name' | 'note';
    strong?: boolean;
    /** A track in a small drawing. */
    thin?: boolean;
    fixed?: boolean;
    aim?: boolean;
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

{#if part === 'grid' || part === 'rule' || part === 'track'}
  <line {...rest} class={[part, thin && 'thin']} />
{:else}
  <text
    {...rest}
    class={[part, strong && 'strong', aim && 'aim', fixed && 'fixed']}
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
</style>
