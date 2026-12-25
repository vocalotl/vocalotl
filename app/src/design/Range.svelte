<svelte:options namespace="svg" />

<script lang="ts">
  // Ranges in a chart over time, in the svg's units: `session` is one recording's 95% range, a capsule from `top` to
  // `bottom` that points past the plot's `height` where it leaves it; `spread` is how the typical voices of a group are
  // spread, beside the plot: a thin line over the usual range and a thick one over the middle half, or an arrow toward it.
  type Props =
    | {
        kind: 'session';
        x: number;
        top: number;
        bottom: number;
        height: number;
      }
    | {
        kind: 'spread';
        group: 'female' | 'male';
        x: number;
        /** The usual range and its middle half, as y positions, high end first. */
        usual: [number, number];
        middle: [number, number];
        height: number;
      };
  let props: Props = $props();
  const inside = (v: number) => Math.max(0, Math.min(props.height, v));
  const above = (x: number) => `M${x - 5} 6L${x} 0L${x + 5} 6`;
  const below = (x: number) =>
    `M${x - 5} ${props.height - 6}L${x} ${props.height}L${x + 5} ${props.height - 6}`;
</script>

{#if props.kind === 'session'}
  <rect
    class="bar"
    x={props.x - 4}
    y={Math.max(0, props.top)}
    width="8"
    height={Math.max(8, inside(props.bottom) - Math.max(0, props.top))}
    rx="4"
  />
  {#if props.top < 0}
    <path class="clip" d={above(props.x)} />
  {/if}
  {#if props.bottom > props.height}
    <path class="clip" d={below(props.x)} />
  {/if}
{:else}
  <!-- an arrow only when the whole middle half is off the plot -->
  {@const low = props.middle[0] > props.height}
  {@const high = props.middle[1] < 0}
  {#if low || high}
    {@const y = low ? props.height - 4 : 4}
    {@const d = low ? 1 : -1}
    <path
      class={['chev', props.group]}
      d="M{props.x - 5} {y - 5 * d}L{props.x} {y}L{props.x + 5} {y - 5 * d}"
    />
  {:else}
    <line
      class={['thin', props.group]}
      x1={props.x}
      x2={props.x}
      y1={inside(props.usual[0])}
      y2={inside(props.usual[1])}
    />
    <line
      class={['thick', props.group]}
      x1={props.x}
      x2={props.x}
      y1={inside(props.middle[0])}
      y2={inside(props.middle[1])}
    />
  {/if}
{/if}

<style>
  .bar {
    fill: var(--accent-data);
    fill-opacity: 0.28;
  }
  .clip {
    fill: none;
    stroke: var(--accent-data);
    stroke-width: 1.5;
  }
  .thin {
    stroke-width: 2;
    stroke-opacity: 0.5;
  }
  .thick {
    stroke-width: 6;
    stroke-linecap: round;
  }
  .chev {
    fill: none;
    stroke-width: 2.5;
    stroke-linecap: round;
  }
  .female {
    stroke: var(--female);
  }
  .male {
    stroke: var(--male);
  }
</style>
