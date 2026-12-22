<svelte:options namespace="svg" />

<script lang="ts">
  // Your earlier sessions on the map plot (parts of its svg): a dashed line to you, and a diamond per session. Each is a
  // link to its page (focusable, Enter opens it) unless the plot is a preview.
  import type { MapPast, View } from '../lib/mapgeom';
  import { toScreen } from '../lib/mapgeom';
  import { trailDay } from '../lib/mapplot';
  import { fmtRes } from '../lib/resonance';

  let {
    points,
    line,
    view,
    preview = false,
    hover = $bindable(null),
    onenter,
  }: {
    /** The sessions with their base positions. */
    points: (MapPast & { x: number; y: number })[];
    /** Path of the line, in base positions. */
    line: string;
    view: View;
    preview?: boolean;
    /** The point under the pointer or focus. */
    hover?: number | null;
    /** The pointer came onto a point. */
    onenter?: () => void;
  } = $props();
</script>

<g
  transform="translate({view.x} {view.y}) scale({view.k})"
  aria-hidden="true"
>
  <path d={line} class="trailline" />
</g>
{#each points as p, i (i)}
  {@const [x, y] = toScreen(view, p.x, p.y)}
  {#if p.id && !preview}
    <!-- each earlier session is a link to its page: focusable, Enter opens it, hover or focus shows the card -->
    <a
      href="#/session/{encodeURIComponent(p.id)}"
      class="pastlink"
      data-testid="past"
      aria-label="Your session of {trailDay(p.date)}: {p.f0.toFixed(0)} Hz, resonance {fmtRes(p.scale)}. Open session"
      onpointerenter={() => {
        hover = i;
        onenter?.();
      }}
      onpointerleave={() => (hover = null)}
      onfocus={() => (hover = i)}
      onblur={() => (hover = null)}
    >
      <circle cx={x} cy={y} r="14" class="hit" />
      <path
        d="M{x} {y - 6}l6 6l-6 6l-6 -6z"
        class="past"
        class:on={hover === i}
      />
      {#if hover === i}
        <circle cx={x} cy={y} r="14" class="ring" />
      {/if}
    </a>
  {:else}
    <path
      d="M{x} {y - 6}l6 6l-6 6l-6 -6z"
      class="past"
      data-testid="past"
      aria-hidden="true"
    >
      <title>
        {
          p.date
            ? `Earlier session, ${p.date.slice(0, 10)}`
            : 'Earlier session'
        }
      </title>
    </path>
  {/if}
{/each}

<style>
  .trailline {
    fill: none;
    stroke: var(--text);
    stroke-opacity: 0.3;
    stroke-width: 1.5;
    stroke-dasharray: 4 4;
    vector-effect: non-scaling-stroke;
  }
  .past {
    fill: var(--surface);
    stroke: var(--text-muted);
    stroke-width: 1.5;
  }
  .pastlink {
    cursor: pointer;
    outline: none;
  }
  .pastlink .hit {
    fill: transparent;
  }
  .ring {
    fill: none;
    stroke: var(--text);
    stroke-width: 2;
  }
  .pastlink:focus-visible .past,
  .past.on {
    stroke: var(--text);
  }
</style>
