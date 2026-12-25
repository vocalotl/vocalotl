<svelte:options namespace="svg" />

<script lang="ts">
  // What a goal or Live aims at, inside a chart's svg, in the svg's units. For a goal: the range to reach on a strip
  // (`band`) or on a map (`area`), the place to stay (`near`), the way to go (`toward`), your usual on a lane (`usual`).
  // On Live's running trace (`trace…`), its dot lane (`lane…`) and the strip of its target sheet (`strip…`): a range of
  // your own, a `-preset` range of the reference voices, the `-side` of a start to go to, and the start itself
  // (`start`, `strip-start`). On a chart over time, the range between two dotted edges (`over-time`). An Androgynous range is a hatch of the `BandDefs` with the same `prefix`.
  import type { PresetId } from '../lib/livetarget';

  let {
    look,
    x,
    y,
    width = 0,
    height = 0,
    preset,
    chosen = false,
    open = false,
    prefix = '',
    ...rest
  }: {
    look:
      | 'band'
      | 'area'
      | 'near'
      | 'toward'
      | 'usual'
      | 'over-time'
      | 'trace'
      | 'trace-preset'
      | 'trace-side'
      | 'lane'
      | 'lane-preset'
      | 'lane-side'
      | 'start'
      | 'strip'
      | 'strip-preset'
      | 'strip-side'
      | 'strip-start';
    x: number;
    /** The top edge; for `toward` and `start` the line itself. */
    y: number;
    /** For `toward`: how far it goes, negative to the left. */
    width?: number;
    height?: number;
    /** The reference range of a `-preset` look. */
    preset?: PresetId;
    /** A `-preset` range that is the target. */
    chosen?: boolean;
    /** `strip`: its ends can be moved. */
    open?: boolean;
    prefix?: string;
    [k: string]: unknown;
  } = $props();
  const tip = $derived(x + width);
  const back = $derived(tip - Math.sign(width) * 10);
  // the dot lane shows its range only as the target; the trace and the strip draw every one and mark the chosen
  const strong = $derived(chosen && look !== 'lane-preset');
  const hatch = $derived(
    preset === 'andro' ? `url(#${prefix}-${strong ? 'k' : 'h'})` : undefined,
  );
  const lines = $derived(
    look === 'lane' ||
      look === 'lane-preset' ||
      (look === 'trace-preset' && chosen),
  );
</script>

{#if look === 'toward'}
  <g {...rest} class="toward">
    <line x1={x} x2={tip} y1={y} y2={y} />
    <path d="M{back} {y - 8}L{tip} {y}L{back} {y + 8}" />
  </g>
{:else if look === 'over-time'}
  <rect
    {...rest}
    class="over-time"
    {x}
    {y}
    {width}
    height={Math.max(1, height)}
  />
  <line class="time-edge" x1={x} x2={x + width} y1={y} y2={y} />
  <line
    class="time-edge"
    x1={x}
    x2={x + width}
    y1={y + height}
    y2={y + height}
  />
{:else if look === 'start'}
  <line {...rest} class="edge" x1={x} x2={tip} y1={y} y2={y} />
{:else if look === 'strip-start'}
  <line {...rest} class="edge short" x1={x} x2={x} y1={y} y2={y + height} />
{:else}
  <rect
    class={[look, preset, chosen && 'chosen', open && 'open']}
    {x}
    {y}
    {width}
    {height}
    fill={hatch}
    rx={
      look === 'area'
        ? 8
        : look === 'band' || look === 'near'
          ? 6
          : look === 'strip'
            ? 3
            : undefined
    }
    {...rest}
  />
  {#if lines}
    {#each [y, y + height] as ly (ly)}
      <line class={['edge', preset]} x1={x} x2={tip} y1={ly} y2={ly} />
    {/each}
  {/if}
{/if}

<style>
  .band,
  .area,
  .near,
  .usual,
  .trace,
  .trace-side,
  .lane,
  .lane-side,
  .strip,
  .strip-side {
    fill: var(--accent-soft);
  }
  .band,
  .area,
  .near,
  .usual,
  .trace,
  .strip {
    stroke: var(--accent-data);
  }
  .over-time {
    fill: var(--accent-soft);
    stroke: none;
  }
  .time-edge {
    stroke: var(--accent-data);
    stroke-dasharray: 2 3;
  }
  .band {
    stroke-width: 1.5;
  }
  .area {
    fill-opacity: 0.55;
    stroke-width: 2;
    stroke-dasharray: 6 4;
  }
  .near {
    stroke-dasharray: 3 3;
  }
  .usual {
    stroke-width: 2;
  }
  .trace {
    fill-opacity: 0.6;
    stroke-width: 2;
    stroke-dasharray: 6 4;
  }
  .trace-side {
    fill-opacity: 0.55;
  }
  .strip {
    fill-opacity: 0.7;
    stroke-width: 2;
  }
  .strip.open {
    stroke-dasharray: 5 3;
  }
  .strip-side {
    fill-opacity: 0.75;
  }
  .trace-preset:not(.chosen) {
    fill-opacity: 0.8;
  }
  rect.masc {
    fill: var(--male-band);
  }
  rect.fem {
    fill: var(--female-band);
  }
  .trace-preset.masc.chosen,
  .strip-preset.masc.chosen {
    fill: var(--male-band-core);
  }
  .trace-preset.fem.chosen,
  .strip-preset.fem.chosen {
    fill: var(--female-band-core);
  }
  .strip-preset.chosen {
    stroke-width: 2;
  }
  .strip-preset.masc.chosen {
    stroke: var(--male);
  }
  .strip-preset.andro.chosen {
    stroke: var(--text-muted);
  }
  .strip-preset.fem.chosen {
    stroke: var(--female);
  }
  .edge {
    stroke: var(--accent-data);
    stroke-width: 2;
    stroke-dasharray: 6 4;
  }
  .edge.short {
    stroke-dasharray: 4 3;
  }
  .edge.masc {
    stroke: var(--male);
  }
  .edge.andro {
    stroke: var(--text-muted);
  }
  .edge.fem {
    stroke: var(--female);
  }
  .toward line {
    stroke: var(--accent-data);
    stroke-width: 4;
  }
  .toward path {
    fill: none;
    stroke: var(--accent-data);
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
