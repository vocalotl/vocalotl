<script lang="ts">
  // Where voices lie from masculine to feminine (docs/design/mockups/map-measures-final.html): the scale with its
  // ambiguous part, and a `VoiceRange` per voice, this voice above and you below. One image to a screen reader when
  // `label` is given, else hidden: the caller says it in words.
  import { AMBIGUOUS, SCALE_END } from '../lib/heard';
  import VoiceRange from './VoiceRange.svelte';

  export interface Lane {
    /** The usual range, the take itself and the middle half, on the scale from -1.5 to 1.5. */
    range: {
      lo: number;
      at: number;
      hi: number;
      mid: { lo: number; hi: number };
    };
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

  const FIRST_WIDTH = 240;
  let measured = $state(0);
  const width = $derived(measured || FIRST_WIDTH);
  const x = (v: number) => ((v + SCALE_END) / (2 * SCALE_END)) * width;
  const two = $derived(lanes.length > 1);
  const g = $derived(
    small
      ? { height: 18, centre: 8, lane: 0, tick: 5 }
      : { height: two ? 46 : 30, centre: 12, lane: 17, tick: 7 },
  );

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
</script>

<div class="heard">
  <span class="scale" bind:clientWidth={measured}>
    <svg
      {width}
      height={g.height}
      viewBox="0 0 {width} {g.height}"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-testid="heard-range"
    >
      <rect
        class="ambiguous"
        x={x(-AMBIGUOUS)}
        width={x(AMBIGUOUS) - x(-AMBIGUOUS)}
        height={g.height}
      />
      <path class="line" d="M0 {g.height - 1}H{width}" stroke-width="2" />
      <path
        class="ticks"
        d="M{x(-AMBIGUOUS)} {g.height - g.tick}v{g.tick}M{x(AMBIGUOUS)} {g.height -
          g.tick}v{g.tick}"
        stroke-width="1.5"
      />
      {#each lanes as l, i (i)}
        <VoiceRange
          points={[
            l.range.lo,
            l.range.mid.lo,
            l.range.at,
            l.range.mid.hi,
            l.range.hi,
          ].map(x)}
          y={g.centre + i * g.lane}
          {width}
          who={l.voice ? 'voice' : 'you'}
          size={small ? 'small' : 'large'}
        />
      {/each}
    </svg>
  </span>
  {#if ends !== 'none'}
    <div
      class="ends"
      class:small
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
  .heard {
    min-width: 0;
  }
  .scale {
    display: block;
    min-width: 0;
  }
  svg {
    display: block;
    max-width: 100%;
  }
  .ambiguous {
    fill: var(--surface-3);
  }
  .line {
    stroke: var(--axis);
  }
  .ticks {
    stroke: var(--border-strong);
  }
  .ends {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    column-gap: var(--sp-2);
    font-size: var(--fs-sm);
    color: var(--text-muted);
  }
  .ends.small {
    font-size: var(--fs-xs);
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
</style>
