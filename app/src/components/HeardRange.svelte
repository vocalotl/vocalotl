<script lang="ts">
  // The range mark of "Heard as" (docs/design/mockups/heard-range-2.html, concept A): a track with a middle mark, a capped
  // bar from the low to the high end of the range, and a diamond cut out of it for this take. An end past the scale is an
  // arrow head. One lane per voice on one scale. One image to a screen reader when `label` is given, else hidden: the
  // caller says it in words.
  import { onScale, SCALE_END, type Range } from '../lib/heard';

  export interface Lane {
    range: Range;
    /** This take, marked with a diamond. */
    at?: number;
    /** A comparison voice (else you). */
    voice?: boolean;
  }

  let {
    lanes,
    small = false,
    ends = 'all',
    label,
  }: {
    lanes: Lane[];
    /** The size of a list row. */
    small?: boolean;
    /** The words under the scale: all three, the two ends, or none. */
    ends?: 'all' | 'two' | 'none';
    label?: string;
  } = $props();

  // The middle word sits under the middle mark. Where it would reach an end word (narrow box, large text, wide font), it
  // takes a line of its own below them, still centred.
  let box = $state(0);
  let first = $state(0);
  let middle = $state(0);
  let last = $state(0);
  const GAP = 8;
  const stacked = $derived(
    ends === 'all' &&
      box > 0 &&
      box / 2 < Math.max(first, last) + middle / 2 + GAP,
  );

  /** The bar in per cent of the scale; a range narrower than the stub (one wholly past an end, too) keeps 4 % to draw. */
  const STUB = 4;
  function bar(r: Range) {
    let a = onScale(r.lo);
    let b = onScale(r.hi);
    if (b - a < STUB) {
      const at = Math.min(100 - STUB, Math.max(0, (a + b - STUB) / 2));
      [a, b] = [at, at + STUB];
    }
    return { left: a, width: b - a };
  }
</script>

<div class:small class:lanes={lanes.length > 1}>
  <div
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
    data-testid="heard-range"
  >
    {#each lanes as l, i (i)}
      {@const b = bar(l.range)}
      <div class="lane" class:voice={l.voice}>
        <i class="trk"></i>
        <i class="mid"></i>
        <i
          class="bar"
          class:past-lo={l.range.lo < -SCALE_END}
          class:past-hi={l.range.hi > SCALE_END}
          style:left="{b.left}%"
          style:width="{b.width}%"
          data-testid="heard-bar"
        ></i>
        {#if l.at !== undefined}
          <i
            class="me"
            style:left="{onScale(l.at)}%"
            data-testid="heard-take"
          ></i>
        {/if}
      </div>
    {/each}
  </div>
  {#if ends !== 'none'}
    <div
      class="ends"
      class:stacked
      aria-hidden="true"
      data-testid="heard-ends"
      bind:clientWidth={box}
    >
      <span bind:offsetWidth={first}>Masculine</span>
      {#if ends === 'all'}
        <span class="middle"
          ><span class="word" bind:offsetWidth={middle}>Ambiguous</span></span
        >
      {/if}
      <span class="last" bind:offsetWidth={last}>Feminine</span>
    </div>
  {/if}
</div>

<style>
  .lane {
    --rc: var(--you);
    position: relative;
    height: 32px;
    margin: 0 var(--sp-3);
  }
  .voice {
    --rc: var(--accent);
  }
  i {
    position: absolute;
    display: block;
  }
  .trk {
    left: -12px;
    right: -12px;
    top: 50%;
    height: 4px;
    margin-top: -2px;
    border-radius: 2px;
    background: var(--axis);
  }
  /* hangs below the track, so it is not taken for a third cap */
  .mid {
    left: 50%;
    top: 50%;
    bottom: -2px;
    width: 2px;
    margin-left: -1px;
    background: var(--border-strong);
  }
  .bar {
    top: 50%;
    height: 14px;
    margin-top: -7px;
    background: var(--rc);
  }
  .bar::before,
  .bar::after {
    content: "";
    position: absolute;
    top: -5px;
    bottom: -5px;
    width: 4px;
    border-radius: 2px;
    background: var(--rc);
  }
  /* a gap between cap and track: teal on the grey track alone is 2.9:1 */
  .bar::before {
    left: 0;
    box-shadow: -2px 0 0 var(--surface);
  }
  .bar::after {
    right: 0;
    box-shadow: 2px 0 0 var(--surface);
  }
  /* runs past the end of the scale: an arrow head instead of a cap */
  .bar.past-lo::before,
  .bar.past-hi::after {
    width: 12px;
    border-radius: 0;
  }
  .bar.past-lo::before {
    left: -12px;
    clip-path: polygon(100% 0, 0 50%, 100% 100%);
  }
  .bar.past-hi::after {
    right: -12px;
    clip-path: polygon(0 0, 100% 50%, 0 100%);
  }
  /* knocked out of the bar, so the range stays one connected span */
  .me {
    top: 50%;
    width: 8px;
    height: 8px;
    margin: -4px 0 0 -4px;
    transform: rotate(45deg);
    background: var(--you-ring);
  }
  .lanes .lane {
    height: 30px;
  }
  .lanes .mid {
    top: 0;
    bottom: 0;
  }
  .ends {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    column-gap: var(--sp-2);
    margin-top: 2px;
    font-size: var(--fs-sm);
    color: var(--text-muted);
  }
  .middle {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
  }
  .word {
    display: inline-block;
  }
  .last {
    margin-left: auto;
  }
  .stacked .middle {
    position: static;
    order: 1;
    flex-basis: 100%;
    text-align: center;
    transform: none;
  }
  .small .lane {
    height: 20px;
    margin: 0 var(--sp-2);
  }
  .small .trk {
    left: -8px;
    right: -8px;
    height: 2px;
    margin-top: -1px;
  }
  .small .mid {
    top: 1px;
    bottom: 1px;
  }
  .small .bar {
    height: 8px;
    margin-top: -4px;
  }
  .small .bar::before,
  .small .bar::after {
    top: -3px;
    bottom: -3px;
    width: 3px;
  }
  .small .bar.past-lo::before,
  .small .bar.past-hi::after {
    top: -2px;
    bottom: -2px;
    width: 8px;
  }
  .small .bar.past-lo::before {
    left: -8px;
  }
  .small .bar.past-hi::after {
    right: -8px;
  }
  .small .ends {
    margin-top: 0;
    font-size: var(--fs-xs);
  }
</style>
