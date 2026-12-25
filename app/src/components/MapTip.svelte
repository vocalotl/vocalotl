<script lang="ts">
  // The card beside the mark under the pointer on the map: a voice, several voices at one spot, you, or an earlier session.
  // Decorative: the same facts are in the names of the marks and in the inspector.
  import type { TipPlace } from '../lib/mapplot';
  import Mark from '../design/Mark.svelte';
  import Tip from '../design/Tip.svelte';

  export type MapTipFacts =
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
  }: { tip: MapTipFacts; place: TipPlace; [k: string]: unknown } = $props();
</script>

{#snippet numbers([hz, res]: [string, string])}
  <div>
    <b>{hz} Hz</b> · <b>{res}</b>
  </div>
{/snippet}

<Tip
  x={place.x}
  y={place.y}
  aria-hidden="true"
  open={tip.kind === 'past' ? 'click or Enter' : undefined}
  style="transform: translate({place.tx}, {place.ty})"
  {...rest}
>
  {#if tip.kind === 'spot'}
    <div>
      <b>{tip.count} voices at this spot</b>
    </div>
    <div class="xs muted">Click to select</div>
  {:else if tip.kind === 'voice'}
    <div class="row">
      <Mark
        kind={
          tip.color === 'var(--female)'
            ? 'female'
            : tip.shape === 'triangle'
              ? 'male'
              : 'voices'
        }
      />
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
      <Mark kind="start" />
      <b>Your session</b>
      {#if tip.day}
        <span class="xs muted">{tip.day}</span>
      {/if}
    </div>
    {@render numbers(tip.numbers)}
  {/if}
</Tip>
