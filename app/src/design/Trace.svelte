<svelte:options namespace="svg" />

<script lang="ts">
  // What a running chart draws, inside its svg, in the svg's units: the `ground` of its plot, the `line` of the values
  // (dotted while `unsure`), a `guide` to follow, the point `now`, a value `past` the axis (`d`), the `silence` where
  // there was no voice (a hatch of the `BandDefs` with the same `prefix`, `strong` for noise) and the `pill` that names it.
  let {
    part,
    unsure = false,
    strong = false,
    prefix = '',
    x,
    y,
    ...rest
  }: {
    part: 'ground' | 'line' | 'guide' | 'now' | 'past' | 'silence' | 'pill';
    unsure?: boolean;
    strong?: boolean;
    prefix?: string;
    x?: number;
    y?: number;
    [k: string]: unknown;
  } = $props();
</script>

{#if part === 'line'}
  <path class="halo" d={rest.d as string} />
  <path
    {...rest}
    class={['line', unsure && 'unsure']}
    stroke-dasharray={unsure ? '0.1 7' : undefined}
  />
{:else if part === 'guide'}
  <line {...rest} class="guide" />
{:else if part === 'now'}
  <circle class="around" cx={x} cy={y} r="11" />
  <circle {...rest} class="now" cx={x} cy={y} r="6" />
{:else if part === 'past'}
  <path {...rest} class="past" />
{:else if part === 'silence'}
  <rect
    {...rest}
    {x}
    {y}
    fill="url(#{prefix}-n)"
    fill-opacity={strong ? 1 : 0.5}
  />
{:else}
  <rect {...rest} class={part} {x} {y} />
{/if}

<style>
  .ground {
    fill: var(--surface-2);
  }
  .halo,
  .line,
  .past {
    fill: none;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .halo {
    stroke: var(--surface);
    stroke-opacity: 0.85;
    stroke-width: 7;
  }
  .line {
    stroke: var(--accent-data);
    stroke-width: 3.5;
  }
  .unsure {
    stroke-width: 3;
  }
  .past {
    stroke: var(--accent-data);
    stroke-width: 2.5;
  }
  .guide {
    stroke: var(--text);
    stroke-width: 2.5;
    stroke-dasharray: 2 7;
    stroke-linecap: round;
  }
  .around {
    fill: var(--you-halo);
  }
  .now {
    fill: var(--accent-data);
    stroke: var(--surface);
    stroke-width: 2.5;
  }
  .pill {
    fill: var(--surface);
    stroke: var(--border-strong);
  }
</style>
