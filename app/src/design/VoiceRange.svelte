<script lang="ts">
  // One voice's value and its range, inside an svg (docs/design/mockups/map-measures-final.html): a thick part for the
  // middle half of the takes, a thin line for the usual range, and the measured value cut out of it as a hole, a circle
  // for a comparison voice and a diamond for you. Past the picture it is cut off flat; the hole stays inside.

  let {
    points,
    y,
    width,
    who,
    size = 'small',
  }: {
    /** In the svg's units: low, middle half from, value, middle half to, high. */
    points: number[];
    /** The centre line. */
    y: number;
    /** The picture's width: what lies past it is cut off. */
    width: number;
    who: 'voice' | 'you';
    size?: 'small' | 'large';
  } = $props();

  /** Thick height, thin height, hole radius. */
  const SIZE = {
    small: { voice: [10, 2.5, 2.2], you: [8, 2, 2.7] },
    large: { voice: [14, 3, 3.6], you: [11, 2.5, 4] },
  };
  const EDGE = 4; // room kept at the picture's ends for the hole
  const WALL = 2; // solid beside the hole
  const TAIL = 4; // thin line that always shows beside the thick part

  const g = $derived.by(() => {
    const [H, L, R] = SIZE[size][who];
    const at = Math.max(EDGE, Math.min(width - EDGE, points[2]));
    const q1 = Math.min(points[1], at - R - WALL);
    const q3 = Math.max(points[3], at + R + WALL);
    const lo = Math.min(points[0], q1 - TAIL);
    const hi = Math.max(points[4], q3 + TAIL);
    return { H, L, R, at, q1, q3, lo, hi, mid: H / 2 + 1 };
  });
</script>

<svg
  class={who}
  y={y - g.mid}
  {width}
  height={g.H + 2}
  overflow="hidden"
  aria-hidden="true"
  data-testid="voice-range"
  data-who={who}
>
  <rect
    x={g.lo}
    y={g.mid - g.L / 2}
    width={g.hi - g.lo}
    height={g.L}
    rx={g.L / 2}
    data-testid="range-usual"
  />
  <rect
    x={g.q1}
    y={g.mid - g.H / 2}
    width={g.q3 - g.q1}
    height={g.H}
    rx="2"
    data-testid="range-middle"
  />
  {#if who === 'you'}
    <path
      class="hole"
      d="M{g.at} {g.mid - g.R}l{g.R} {g.R}l{-g.R} {g.R}l{-g.R} {-g.R}z"
      data-testid="range-at"
    />
  {:else}
    <circle class="hole" cx={g.at} cy={g.mid} r={g.R} data-testid="range-at" />
  {/if}
</svg>

<style>
  .voice {
    fill: var(--accent);
  }
  .you {
    fill: var(--you);
  }
  .hole {
    fill: var(--surface);
  }
</style>
