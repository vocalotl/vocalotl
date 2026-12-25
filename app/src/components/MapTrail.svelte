<svelte:options namespace="svg" />

<script lang="ts">
  // Your earlier sessions on the map plot (parts of its svg): a dashed line to you, and a diamond per session. Each is a
  // link to its page (focusable, Enter opens it) unless the plot is a preview.
  import PlotPart from '../design/PlotPart.svelte';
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

<g transform="translate({view.x} {view.y}) scale({view.k})" aria-hidden="true">
  <PlotPart part="trail" d={line} />
</g>
{#each points as p, i (i)}
  {@const [x, y] = toScreen(view, p.x, p.y)}
  {#if p.id && !preview}
    <!-- each earlier session is a link to its page: focusable, Enter opens it, hover or focus shows the card -->
    <PlotPart
      part="link"
      href="#/session/{encodeURIComponent(p.id)}"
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
      <PlotPart part="hit" cx={x} cy={y} r="14" />
      <PlotPart
        part="session"
        d="M{x} {y - 6}l6 6l-6 6l-6 -6z"
        on={hover === i}
      />
      {#if hover === i}
        <PlotPart part="ring" cx={x} cy={y} r="14" />
      {/if}
    </PlotPart>
  {:else}
    <PlotPart
      part="session"
      d="M{x} {y - 6}l6 6l-6 6l-6 -6z"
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
    </PlotPart>
  {/if}
{/each}
