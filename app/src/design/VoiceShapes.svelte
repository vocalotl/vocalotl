<script lang="ts">
  // How the female and male voices are spread along one measurement, with a `VoiceRange` for this voice and one for you
  // below. Drawn at the real width, never stretched. Labels off: one shape of all voices.
  import VoiceRange from './VoiceRange.svelte';

  export interface Curves {
    /** The ends of the axis, in the model's units. */
    axis: number[];
    /** Heights (0 to 1) at even steps of the axis; null where a group is too small to draw. */
    F: number[] | null;
    M: number[] | null;
    all: number[];
  }

  let {
    curves,
    labels,
    voice,
    you,
    full = false,
    label,
  }: {
    curves: Curves;
    labels: boolean;
    /** Low, middle half from, value, middle half to, high, on the axis. */
    voice?: number[];
    you?: number[];
    /** The opened row's size. */
    full?: boolean;
    /** Said to a screen reader; without it the picture is hidden. */
    label?: string;
  } = $props();

  const MIN_WIDTH = 64;
  let measured = $state(0);
  const width = $derived(Math.max(MIN_WIDTH, measured));
  const g = $derived(
    full
      ? {
          height: you ? 104 : 88,
          base: 66,
          tall: 60,
          line: 2,
          centre: 78,
          lane: 17,
        }
      : {
          height: you ? 50 : 40,
          base: 23,
          tall: 21.5,
          line: 1.5,
          centre: 32.5,
          lane: 11.5,
        },
  );
  const shapes = $derived(
    labels
      ? ([
          ['male', curves.M],
          ['female', curves.F],
        ] as const)
      : ([['all', curves.all]] as const),
  );
  const outline = (heights: number[]) =>
    heights
      .map(
        (z, n) =>
          `${n ? 'L' : 'M'}${((n * width) / (heights.length - 1)).toFixed(1)} ${(g.base - z * g.tall).toFixed(1)}`,
      )
      .join('');
  const across = (points: number[]) => {
    const [lo, hi] = curves.axis;
    return points.map((x) => ((x - lo) / (hi - lo)) * width);
  };
</script>

<span class="shapes" bind:clientWidth={measured}>
  <svg
    {width}
    height={g.height}
    viewBox="0 0 {width} {g.height}"
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  >
    {#each shapes as [group, heights] (group)}
      {#if heights}
        {@const d = outline(heights)}
        <path class="area {group}" d="{d}L{width} {g.base}L0 {g.base}Z" />
        <path
          class="line {group}"
          {d}
          stroke-width={g.line}
          stroke-dasharray={
            group === 'male' ? `${g.line * 2.5} ${g.line * 2}` : undefined
          }
        />
      {/if}
    {/each}
    <rect class="base" y={g.base - 0.75} {width} height="1.5" />
    {#if voice}
      <VoiceRange
        points={across(voice)}
        y={g.centre}
        {width}
        who="voice"
        size={full ? 'large' : 'small'}
      />
    {/if}
    {#if you}
      <VoiceRange
        points={across(you)}
        y={g.centre + g.lane}
        {width}
        who="you"
        size={full ? 'large' : 'small'}
      />
    {/if}
  </svg>
</span>

<style>
  .shapes {
    display: block;
    min-width: 0;
  }
  svg {
    display: block;
    overflow: visible;
  }
  .line {
    fill: none;
  }
  .line.female {
    stroke: var(--female);
  }
  .line.male {
    stroke: var(--male);
  }
  .line.all {
    stroke: var(--text-muted);
  }
  .area.female {
    fill: var(--female-band);
  }
  .area.male {
    fill: var(--male-band);
  }
  .area.all {
    fill: var(--surface-3);
  }
  .base {
    fill: var(--axis);
  }
</style>
