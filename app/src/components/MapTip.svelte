<script lang="ts">
  // The card beside the mark under the pointer on the map: a voice, several voices at one spot, you, or an earlier session.
  // Decorative: the same facts are in the names of the marks and in the inspector.
  import type { TipPlace } from '../lib/mapplot';
  import { markerPath } from '../lib/mapgeom';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';

  export type Tip =
    | { kind: 'spot'; count: number }
    | {
        kind: 'voice';
        group: string;
        shape: 'circle' | 'triangle';
        color: string;
        corpus: string;
        numbers: [string, string];
        /** "a 2.1 s clip", when it can be played. */
        clip: string;
      }
    | { kind: 'you'; numbers: [string, string] }
    | { kind: 'past'; day: string; numbers: [string, string] };

  let {
    tip,
    place,
    ...rest
  }: { tip: Tip; place: TipPlace; [k: string]: unknown } = $props();
</script>

{#snippet numbers([hz, res]: [string, string])}
  <div>
    <b>{hz} Hz</b> · <b>{res}</b>
  </div>
{/snippet}

<div
  class="ctip"
  aria-hidden="true"
  {...rest}
  style="left:{place.x}px;top:{place.y}px;--tx:{place.tx};--ty:{place.ty}"
>
  {#if tip.kind === 'spot'}
    <div>
      <b>{tip.count} voices at this spot</b>
    </div>
    <div class="xs muted">Click to select</div>
  {:else if tip.kind === 'voice'}
    <div class="row">
      <svg width="14" height="14" viewBox="-8 -8 16 16" aria-hidden="true">
        <path d={markerPath([[0, 0]], tip.shape, 5)} fill={tip.color} />
      </svg>
      <b>{tip.group}</b>
      {#if tip.corpus}
        <span class="xs muted">{tip.corpus}</span>
      {/if}
    </div>
    {@render numbers(tip.numbers)}
    <div class="xs muted">
      Click to select{tip.clip ? ` · has ${tip.clip}` : ''}
    </div>
  {:else if tip.kind === 'you'}
    <div><b>You</b></div>
    {@render numbers(tip.numbers)}
    <div class="xs muted">Click to select</div>
  {:else}
    <div class="row">
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <path
          d="M7 1.5L12.5 7L7 12.5L1.5 7Z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
        />
      </svg>
      <b>Your session</b>
      {#if tip.day}
        <span class="xs muted">{tip.day}</span>
      {/if}
    </div>
    {@render numbers(tip.numbers)}
    <div class="open">
      <ChevronRight size={14} aria-hidden="true" />Open session<kbd
        >click or Enter</kbd
      >
    </div>
  {/if}
</div>

<style>
  .ctip {
    position: absolute;
    z-index: var(--z-tooltip);
    transform: translate(var(--tx), var(--ty));
    pointer-events: none;
    min-width: 150px;
    padding: var(--sp-2) var(--sp-3);
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: var(--r-sm);
    box-shadow: var(--elev-2);
    font-size: var(--fs-sm);
  }
  .row {
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: var(--sp-icon);
    white-space: nowrap;
  }
  b {
    font-variant-numeric: tabular-nums;
  }
  .xs {
    font-size: var(--fs-xs);
  }
  .open {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
    margin-top: var(--sp-2);
    padding-top: var(--sp-2);
    border-top: 1px solid var(--border);
    color: var(--accent-link);
    font-weight: var(--fw-semibold);
    font-size: var(--fs-xs);
    white-space: nowrap;
  }
  kbd {
    margin-left: auto;
    padding-left: var(--sp-4);
    font: inherit;
    font-weight: var(--fw-medium);
    color: var(--text-muted);
  }
</style>
