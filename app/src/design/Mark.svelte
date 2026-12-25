<script lang="ts">
  import type { Snippet } from 'svelte';
  // What a chart draws: the same shape, line and colour as in its legend. Without `x` it is the small one for a legend or
  // a line of words; with `x` and `y` (its centre, in the svg's units) it is drawn in a chart. The words beside it say
  // what it means, so in a legend it is decoration. Other attributes go to the shape drawn in a chart.
  let {
    kind,
    letter = 'A',
    large = false,
    hollow = false,
    x,
    y,
    width = 0,
    height = 0,
    d = '',
    from,
    preset,
    block = false,
    r,
    way = 1,
    children,
    ...rest
  }: {
    kind:
      | 'you'
      | 'female'
      | 'male'
      | 'you-range'
      | 'start'
      | 'start-line'
      | 'start-bar'
      | 'session'
      | 'inside'
      | 'outside'
      | 'other-mic'
      | 'other-mic-session'
      | 'not-compared'
      | 'noise-band'
      | 'target'
      | 'target-outline'
      | 'voice'
      | 'voices'
      | 'you-label'
      | 'span'
      | 'value'
      | 'favourite'
      | 'ambiguous'
      | 'picked'
      | 'period'
      | 'band'
      | 'you-tall'
      | 'dot'
      | 'dot-off';
    /** For `voice`: the name it has in the chart. */
    letter?: string;
    /** `you` on a map: with a halo. `voice` in a list: a disc as big as its row's controls. */
    large?: boolean;
    /** `you`, `you-range` and `session` that are not compared: hollow and dashed. */
    hollow?: boolean;
    x?: number;
    y?: number;
    /** `you-label`: as wide as its words need. In a chart: `span` and `you-range` cover this from `x`, `y` down (a range without `height` is a line), and
     *  `start-line` stands this tall. */
    width?: number;
    height?: number;
    /** `voices` in a chart: the dots, as `M x y h0` for each. */
    d?: string;
    /** `band`: the swatch of a target's range; `none` holds its place while it is not known. */
    preset?: 'masc' | 'andro' | 'fem' | 'goal' | 'none';
    /** `band`: as wide as its box. */
    block?: boolean;
    /** `dot`, and `session` in a chart (the latest is the larger): its radius. */
    r?: number;
    /** `dot-off`: past the scale upward (1) or downward (-1). */
    way?: 1 | -1;
    /** `voice` in a chart, moved aside: where it really is, with a line to it. */
    from?: { x: number; y: number };
    /** The words of `you-label`. */
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
  const inChart = $derived(x !== undefined);
  const STAR =
    'M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z';
</script>

{#if kind === 'band'}
  <span
    {...rest}
    class={['band', preset, block && 'block']}
    aria-hidden="true"
  ></span>
{:else if kind === 'you-tall'}
  <path {...rest} class="you ring tall" d="M{x} {y}l6 13l-6 13l-6 -13z" />
{:else if kind === 'dot'}
  <circle {...rest} class="vowel" cx={x} cy={y} {r} />
{:else if kind === 'dot-off'}
  <path
    {...rest}
    class="vowel-off"
    fill="none"
    d="M{x! - 5} {y! + way * 7}l5 {-way * 7}l5 {way * 7}"
  />
{:else if kind === 'you' && large}
  <svg
    {...rest}
    x={(x ?? 0) - 18}
    y={(y ?? 0) - 18}
    width="36"
    height="36"
    viewBox="-18 -18 36 36"
    aria-hidden="true"
  >
    <path class="halo" d="M0 -16L16 0L0 16L-16 0Z" />
    <path class="you ring" d="M0 -10L10 0L0 10L-10 0Z" />
  </svg>
{:else if kind === 'you' && inChart}
  <path
    {...rest}
    class={hollow ? 'not-you' : 'you'}
    d="M{x} {y! - 5}l5 5l-5 5l-5 -5Z"
  />
{:else if kind === 'start' && inChart}
  <path {...rest} class="past" d="M{x} {y! - 7}l7 7l-7 7l-7 -7Z" />
{:else if kind === 'start-line' && inChart && width}
  <line
    {...rest}
    class="start-line across"
    x1={x}
    x2={x! + width}
    y1={y}
    y2={y}
  />
{:else if kind === 'start-line' && inChart}
  <line
    {...rest}
    class="since"
    x1={x}
    x2={x}
    y1={y! - height / 2}
    y2={y! + height / 2}
  />
{:else if kind === 'you-range' && inChart}
  {#if height}
    <rect
      {...rest}
      class="you-range"
      {x}
      {y}
      {width}
      {height}
      rx={Math.min(width, height) / 2}
    />
  {:else}
    <line
      {...rest}
      class={['ci', hollow && 'not-compared-ci']}
      x1={x}
      x2={x! + width}
      y1={y}
      y2={y}
    />
  {/if}
{:else if kind === 'span'}
  <rect {...rest} class="noise span" {x} {y} {width} {height} />
{:else if kind === 'ambiguous'}
  <svg width="12" height="12" aria-hidden="true">
    <circle class="ambiguous" cx="6" cy="6" r="4.5" />
  </svg>
{:else if kind === 'favourite' && !inChart}
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <path class="fav" d={STAR} />
  </svg>
{:else if kind === 'favourite'}
  <g {...rest} transform="translate({x! - 8} {y! - 8}) scale(.6667)">
    <path class="fav" d={STAR} />
  </g>
{:else if kind === 'value'}
  <circle {...rest} class="value" cx={x} cy={y} r="5" />
{:else if kind === 'you-label'}
  <g {...rest} transform="translate({x} {y})">
    <rect class="you" x="0" y="-15" width={width || 44} height="22" rx="11" />
    <text class="on-you" x={(width || 44) / 2} y="0" text-anchor="middle"
      >{@render children?.()}</text
    >
  </g>
{:else if kind === 'voice' && inChart}
  {#if from}
    <line
      class="leader"
      x1={from.x}
      y1={from.y}
      x2={x}
      y2={y}
      data-testid="leader"
    />
    <circle class="leader-end" cx={from.x} cy={from.y} r="2.5" />
  {/if}
  <circle {...rest} class="voice" cx={x} cy={y} r="11" />
  <text class="disc" {x} y={y! + 4} text-anchor="middle">{letter}</text>
{:else if kind === 'voices' && d}
  <path {...rest} class="dots" {d} />
{:else if kind === 'voice' && large}
  <svg class="listed" aria-hidden="true">
    <circle class="voice" cx="50%" cy="50%" r="47.3%" />
    <text class="big" x="50%" y="50%" text-anchor="middle">{letter}</text>
  </svg>
{:else if kind === 'female' && inChart}
  <circle {...rest} class="female" cx={x} cy={y} r="4" />
{:else if kind === 'male' && inChart}
  <path {...rest} class="male" d="M{x} {y! - 5}l4.75 8.5h-9.5Z" />
{:else if kind === 'session' && inChart}
  <circle {...rest} class={['dot', hollow && 'other']} cx={x} cy={y} {r} />
{:else if kind === 'picked'}
  <circle {...rest} class="picked" cx={x} cy={y} r="10" />
{:else if (kind === 'inside' || kind === 'other-mic') && inChart}
  <circle
    {...rest}
    class={['hollow', kind === 'other-mic' && 'dash']}
    cx={x}
    cy={y}
    r="6"
  />
{:else if kind === 'outside' && inChart}
  <circle {...rest} class="dot" cx={x} cy={y} r="6" />
{:else if kind === 'other-mic-session' && inChart}
  <rect
    {...rest}
    class="hollow dash"
    x={x! - 6}
    y={y! - 6}
    width="12"
    height="12"
  />
{:else if kind === 'not-compared' && inChart}
  <rect
    {...rest}
    class="not-compared quiet"
    x={x! - 5}
    y={y! - 5}
    width="10"
    height="10"
    rx="2"
  />
{:else if kind === 'period'}
  <rect {...rest} class="period" {x} {y} {width} {height} />
{:else if kind === 'you'}
  <svg width="10" height="10" viewBox="-5 -5 10 10" aria-hidden="true">
    <path class="you" d="M0 -5L5 0L0 5L-5 0Z" />
  </svg>
{:else if kind === 'female'}
  <svg width="10" height="10" aria-hidden="true">
    <circle class="female" cx="5" cy="5" r="5" />
  </svg>
{:else if kind === 'male'}
  <svg width="12" height="10" aria-hidden="true">
    <path class="male" d="M6 0L12 10H0Z" />
  </svg>
{:else if kind === 'you-range'}
  <svg width="16" height="12" aria-hidden="true">
    <rect class="you-range" x="1" y="1" width="14" height="10" rx="2" />
  </svg>
{:else if kind === 'start'}
  <svg width="12" height="12" aria-hidden="true">
    <path class="start" d="M6 1L11 6L6 11L1 6Z" />
  </svg>
{:else if kind === 'start-line'}
  <svg width="22" height="6" aria-hidden="true">
    <line class="start-line" x1="0" x2="22" y1="3" y2="3" />
  </svg>
{:else if kind === 'start-bar'}
  <svg width="4" height="14" aria-hidden="true">
    <line class="since" x1="2" x2="2" y1="0" y2="14" />
  </svg>
{:else if kind === 'session'}
  <svg width="18" height="14" aria-hidden="true">
    <rect class="data range" x="5" y="0" width="8" height="14" rx="4" />
    <circle class="data" cx="9" cy="7" r="4" />
  </svg>
{:else if kind === 'inside' || kind === 'other-mic'}
  <svg width="16" height="16" aria-hidden="true">
    <circle
      class="hollow"
      class:dash={kind === 'other-mic'}
      cx="8"
      cy="8"
      r="5"
    />
  </svg>
{:else if kind === 'outside'}
  <svg width="16" height="16" aria-hidden="true">
    <circle class="data" cx="8" cy="8" r="6" />
  </svg>
{:else if kind === 'other-mic-session'}
  <svg width="16" height="16" aria-hidden="true">
    <rect class="hollow dash" x="2" y="2" width="12" height="12" />
  </svg>
{:else if kind === 'not-compared'}
  <svg width="14" height="14" aria-hidden="true">
    <rect class="not-compared" x="2" y="2" width="10" height="10" rx="2" />
  </svg>
{:else if kind === 'noise-band'}
  <svg width="22" height="14" aria-hidden="true">
    <rect class="noise" x="1" y="2" width="20" height="10" />
  </svg>
{:else if kind === 'target'}
  <svg width="18" height="12" aria-hidden="true">
    <rect class="target" width="18" height="12" rx="2" />
  </svg>
{:else if kind === 'target-outline'}
  <svg width="16" height="12" aria-hidden="true">
    <rect class="target-outline" x="1" y="1" width="14" height="10" rx="2" />
  </svg>
{:else if kind === 'voice'}
  <svg width="16" height="16" aria-hidden="true">
    <circle class="voice" cx="8" cy="8" r="7" />
    <text x="8" y="11.5" text-anchor="middle">{letter}</text>
  </svg>
{:else}
  <svg width="10" height="10" aria-hidden="true">
    <circle class="voices" cx="5" cy="5" r="3.5" />
  </svg>
{/if}

<style>
  svg {
    flex: none;
  }
  .you {
    fill: var(--you);
  }
  .ring {
    stroke: var(--you-ring);
    stroke-width: 2;
  }
  .tall {
    stroke-linejoin: round;
  }
  .vowel {
    fill: var(--you);
    stroke: var(--surface);
  }
  .vowel-off {
    stroke: var(--you);
    stroke-width: 2.5;
  }
  .band {
    display: inline-block;
    width: 28px;
    height: 12px;
    border-radius: var(--r-full);
    flex: none;
  }
  .band.block {
    width: 100%;
  }
  .band.masc {
    background: var(--male-band-core);
    box-shadow: inset 0 0 0 var(--mark-ring) var(--male);
  }
  .band.fem {
    background: var(--female-band-core);
    box-shadow: inset 0 0 0 var(--mark-ring) var(--female);
  }
  .band.andro {
    background: repeating-linear-gradient(
      45deg,
      var(--surface-3) 0 4px,
      var(--border-strong) 4px 6px
    );
    box-shadow: inset 0 0 0 var(--mark-ring) var(--text-muted);
  }
  .band.goal {
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 var(--mark-ring) var(--accent-data);
  }
  .band.none {
    background: var(--surface-3);
  }
  .halo {
    fill: var(--you-halo);
  }
  .female {
    fill: var(--female);
  }
  .male {
    fill: var(--male);
  }
  .you-range {
    fill: var(--you-halo);
    fill-opacity: 0.35;
    stroke: var(--you);
    stroke-width: 1.25;
    stroke-dasharray: 4 3;
  }
  .start {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
  }
  .start-line {
    stroke: var(--text-muted);
    stroke-dasharray: 6 4;
  }
  .data {
    fill: var(--accent-data);
  }
  .range {
    fill-opacity: 0.28;
  }
  .hollow {
    fill: var(--surface);
    stroke: var(--text-muted);
    stroke-width: 2;
  }
  .dash {
    stroke-dasharray: 3 2;
  }
  .not-compared {
    fill: none;
    stroke: var(--warn);
    stroke-width: 1.5;
    stroke-dasharray: 2 2;
  }
  .noise {
    fill: var(--surface-2);
    stroke: var(--border-strong);
    stroke-dasharray: 3 2;
  }
  .target {
    fill: var(--accent-soft);
    stroke: var(--accent-data);
    stroke-dasharray: 2 2;
  }
  .target-outline {
    fill: none;
    stroke: var(--accent-data);
    stroke-width: 1.5;
    stroke-dasharray: 3 2;
  }
  .voice {
    fill: var(--surface);
    stroke: var(--text);
    stroke-width: 1.5;
  }
  .voices {
    fill: var(--text-muted);
    fill-opacity: 0.5;
  }
  text {
    font-size: var(--fs-mark);
    font-weight: var(--fw-bold);
    fill: var(--text);
  }
  .disc {
    font-size: var(--fs-chart);
  }
  .listed {
    width: 1.75rem;
    height: 1.75rem;
  }
  .big {
    font-size: var(--fs-sm);
    dominant-baseline: central;
  }
  .on-you {
    font-size: var(--fs-chart);
    fill: var(--you-ring);
  }
  .not-you {
    fill: var(--surface);
    stroke: var(--text-muted);
    stroke-width: 2.5;
  }
  .past {
    fill: var(--surface);
    stroke: var(--you);
    stroke-width: 2;
  }
  .since {
    stroke: var(--text-muted);
    stroke-width: 1.5;
    stroke-dasharray: 4 3;
  }
  .ci {
    stroke: var(--you);
    stroke-width: 2;
  }
  .not-compared-ci {
    stroke: var(--text-muted);
    stroke-dasharray: 4 3;
  }
  .span {
    stroke-dasharray: 3 3;
  }
  .value {
    fill: var(--accent-data);
    stroke: var(--surface);
    stroke-width: 1.5;
  }
  .ambiguous {
    fill: var(--surface);
    stroke: var(--text);
    stroke-width: 2;
  }
  .fav {
    fill: var(--accent-data);
    stroke: var(--surface);
    stroke-width: 2.5;
  }
  .leader {
    stroke: var(--text);
    stroke-width: 1;
  }
  .leader-end {
    fill: var(--text);
  }
  .across {
    stroke-width: 1.5;
  }
  .dot {
    fill: var(--accent-data);
    stroke: var(--surface);
    stroke-width: 2;
  }
  .dot.other {
    fill: var(--surface);
    stroke: var(--text-muted);
    stroke-dasharray: 3 2;
  }
  .picked {
    fill: none;
    stroke: var(--accent-data);
    stroke-width: 2;
  }
  .quiet {
    opacity: 0.8;
    pointer-events: none;
  }
  .period {
    fill: var(--accent-soft);
    fill-opacity: 0.5;
  }
  .dots {
    fill: none;
    stroke: var(--text-muted);
    stroke-opacity: 0.28;
    stroke-width: 3.6;
    stroke-linecap: round;
  }
</style>
