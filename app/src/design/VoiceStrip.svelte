<script lang="ts">
  // One measure against two groups of voices: the Female density above the axis, the Male density mirrored below it, the
  // middle half of each as a thick bar, and your value as an ink diamond with its range and a line across both. Colour is
  // backed by the names at the ridges and by the text in `summary`; shapes are the same as on the map.
  import { scaleLinear, scaleLog } from 'd3-scale';
  import type { Bands } from '../lib/bands';

  let {
    log = false,
    dom,
    grid,
    densities,
    female,
    male,
    value,
    ci,
    p90,
    ticks,
    tickText,
    summary,
    labels = false,
    hollow = false,
  }: {
    log?: boolean;
    dom: [number, number];
    /** The values the densities are given at, over `dom`. */
    grid: number[];
    /** Female, then male. */
    densities: [number[], number[]] | null;
    female: Bands | null;
    male: Bands | null;
    value: number;
    ci: [number, number] | null;
    p90?: number | null;
    /** The values to label, for a strip that is narrow or wide. */
    ticks: (narrow: boolean) => number[];
    tickText: (v: number) => string | number;
    summary: string;
    /** Draw "Female" and "Male" at their ridges. */
    labels?: boolean;
    /** Your marker is hollow and its range dashed: not compared. */
    hollow?: boolean;
  } = $props();

  // drawn at the width it is shown at, so the text is a real 11 px
  let W = $state(320);
  const A = 36; // half height of a ridge
  const MID = $derived(labels ? 62 : 44);
  const H = $derived(MID + A + (labels ? 48 : 38));
  const PAD = 8;
  const x = $derived(
    (log ? scaleLog() : scaleLinear()).domain(dom).range([PAD, W - PAD]),
  );
  const peak = $derived(Math.max(1e-9, ...(densities?.flat() ?? [])));
  const ridge = (d: number[], sgn: -1 | 1) =>
    `M${x(grid[0])} ${MID + sgn * 3}` +
    d
      .map(
        (v, i) =>
          `L${x(grid[i]).toFixed(1)} ${(MID + sgn * (3 + (v / peak) * (A - 3))).toFixed(1)}`,
      )
      .join('') +
    `L${x(grid[grid.length - 1])} ${MID + sgn * 3}Z`;
  // the group name sits at the median of its ridge, moved aside when your marker is there
  const labelX = (g: Bands | null) => {
    if (!g) return null;
    let v = x(g.p50);
    if (Math.abs(v - x(value)) < 40) v = x(value) + (v < x(value) ? -44 : 44);
    return v;
  };
</script>

<div class="wrap" bind:clientWidth={W}>
  <svg
    class="dist"
    width={W}
    height={H}
    viewBox="0 0 {W} {H}"
    role="img"
    aria-label={summary}
    data-testid="dist-strip"
  >
    {#each ticks(W < 420) as t (t)}
      <line class="gl" x1={x(t)} x2={x(t)} y1={MID - A - 4} y2={MID + A + 4} />
      <text class="tick" x={x(t)} y={H - 4} text-anchor="middle"
        >{tickText(t)}</text
      >
    {/each}
    {#if densities}
      <path class="ridge female" d={ridge(densities[0], -1)} />
      <path class="ridge male" d={ridge(densities[1], 1)} />
    {/if}
    {#if female}
      <line
        class="half female"
        x1={x(female.p25)}
        x2={x(female.p75)}
        y1={MID - 3}
        y2={MID - 3}
      />
    {/if}
    {#if male}
      <line
        class="half male"
        x1={x(male.p25)}
        x2={x(male.p75)}
        y1={MID + 3}
        y2={MID + 3}
      />
    {/if}
    <line class="ax" x1={PAD} x2={W - PAD} y1={MID} y2={MID} />
    {#if ci}
      <rect
        class={['range', hollow && 'hollow']}
        x={x(ci[0])}
        y={MID - 7}
        width={Math.max(0, x(ci[1]) - x(ci[0]))}
        height="14"
        rx="7"
        stroke-dasharray={hollow ? '4 3' : undefined}
        data-testid="you-range"
      />
    {/if}
    <line
      class={['at', hollow && 'hollow']}
      x1={x(value)}
      x2={x(value)}
      y1={MID - A - 4}
      y2={MID + A + 4}
    />
    {#if labels}
      {@const fx = labelX(female)}
      {@const mx = labelX(male)}
      {#if fx !== null}
        <text class="glabel female" x={fx} y={MID - A - 10} text-anchor="middle"
          >Female</text
        >
      {/if}
      {#if mx !== null}
        <text class="glabel male" x={mx} y={MID + A + 20} text-anchor="middle"
          >Male</text
        >
      {/if}
    {/if}
    {#if p90 && Number.isFinite(p90)}
      <line
        class="p90"
        x1={x(p90)}
        x2={x(p90)}
        y1={MID - 9}
        y2={MID + 9}
        data-testid="p90-tick"
      />
      <text class="tick" x={x(p90) + 6} y={MID + 27}>p90</text>
    {/if}
    <path
      class={['you', hollow && 'hollow']}
      d="M{x(value)} {MID - 8}L{x(value) + 8} {MID}L{x(value)} {MID + 8}L{x(value) - 8} {MID}Z"
      data-testid={hollow ? 'you-hollow' : 'you-mark'}
    />
  </svg>
</div>

<style>
  .wrap {
    width: 100%;
  }
  .dist {
    display: block;
  }
  .gl {
    stroke: var(--grid);
    stroke-width: 1;
  }
  .ax {
    stroke: var(--axis);
    stroke-width: 1;
  }
  .ridge {
    stroke-width: 1.5;
  }
  .half {
    stroke-width: 4;
    stroke-linecap: round;
  }
  .ridge.female {
    fill: var(--female-band);
    stroke: var(--female);
  }
  .ridge.male {
    fill: var(--male-band);
    stroke: var(--male);
  }
  .half.female {
    stroke: var(--female);
  }
  .half.male {
    stroke: var(--male);
  }
  .range {
    fill: var(--you-halo);
  }
  .range.hollow {
    fill: none;
    stroke: var(--text-muted);
    stroke-width: 1.5;
  }
  .at {
    stroke: var(--you);
    stroke-width: 1.5;
  }
  .at.hollow {
    stroke: var(--text-muted);
    stroke-dasharray: 4 3;
  }
  .you {
    fill: var(--you);
    stroke: var(--you-ring);
    stroke-width: 2;
  }
  .you.hollow {
    fill: var(--surface);
    stroke: var(--text-muted);
    stroke-width: 2.5;
  }
  .p90 {
    stroke: var(--text);
    stroke-width: 2;
  }
  .glabel {
    font-size: var(--fs-chart);
    font-weight: var(--fw-semibold);
  }
  .glabel.female {
    fill: var(--female-text);
  }
  .glabel.male {
    fill: var(--male-text);
  }
  .tick {
    fill: var(--text-muted);
    font-size: var(--fs-chart);
  }
</style>
