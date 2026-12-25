<script lang="ts">
  // "Voices near you" on the result and session pages: the five closest reference speakers with a clip, each with its play
  // ring, group marker, numbers, source and the pitch difference in semitones. Two rows that would show the same numbers get
  // one more digit.
  import { UNITS } from '../lib/measures';
  import { nearestVoices, type Reference } from '../lib/reference';
  import { semitones } from '../lib/units';
  import { REASON_TEXT, type Reason } from '../lib/quality';
  import { roundRows } from '../lib/rounding';
  import Collapsible from '../design/Collapsible.svelte';
  import IconButton from '../design/IconButton.svelte';
  import Mark from '../design/Mark.svelte';
  import Row from '../design/Row.svelte';
  import ClipButton from './ClipButton.svelte';
  import { mapHref } from '../lib/router.svelte';
  import Locate from '@lucide/svelte/icons/locate-fixed';
  import Users from '@lucide/svelte/icons/users';

  let {
    reference,
    f0,
    scale,
    why = null,
    title,
    sessionId,
  }: {
    reference: Reference;
    f0: number;
    scale: number;
    /** Why the page rejects your resonance (`scale` is then NaN): the voices are near by pitch alone. */
    why?: Reason | null;
    title: string;
    /** The session these voices are near: the Map opened by "Show on map" keeps it focused. */
    sessionId?: string;
  } = $props();
  // the difference from you, without a plus sign (the mockup); a real minus for lower voices
  const st = (v: number) => {
    const r = Number(v.toFixed(1));
    return `${r < 0 ? '−' : ''}${Math.abs(r).toFixed(1)}`;
  };
  const near = $derived(nearestVoices(reference, f0, scale));
  const rows = $derived.by(() => {
    // rounded as drawn ("188 Hz · 0.98"); a row that would read the same as another gets one more digit
    const r = roundRows(
      near.map((n) => ({
        f0: reference.f0[n.index],
        scale: reference.scale[n.index],
      })),
    );
    return near.map((n, k) => {
      const i = n.index;
      const dur = reference.dur?.[i] ?? 0;
      return {
        i,
        clip: reference.clip?.[i] ?? '',
        f0: r[k].f0,
        scale: r[k].scale,
        female: reference.label[i] === 'F',
        source: [reference.corpus?.[i], dur > 0 ? `${dur.toFixed(1)} s` : '']
          .filter(Boolean)
          .join(' · '),
        st: st(semitones(reference.f0[i], f0)),
      };
    });
  });
</script>

{#snippet count()}
  <span class="xs muted num">{rows.length}</span>
{/snippet}

{#if rows.length}
  <section class="near" aria-label={title} data-testid="near-voices">
    <Collapsible {title} heading icon={Users} after={count}>
      {#if why}
        <p class="small muted" data-testid="near-by-pitch">
          {REASON_TEXT[why]}: near you by pitch only.
        </p>
      {/if}
      <ol>
        {#each rows as r (r.i)}
          <Row as="li" short flush>
            {#snippet picture()}
              <span class="start">
                <ClipButton
                  clip={r.clip}
                  what="{r.f0} Hz, resonance {r.scale}"
                />
                <Mark kind={r.female ? 'female' : 'male'} />
                <span class="sr-only">{r.female ? 'Female' : 'Male'}</span>
              </span>
            {/snippet}
            {#snippet words()}
              <b class="num">{r.f0} Hz · {r.scale}</b>
              <span>{r.source}</span>
            {/snippet}
            <span class="xs muted num">{r.st} {UNITS.st.short}</span>
            <span class="locate">
              <IconButton
                icon={Locate}
                href={mapHref(r.clip, sessionId)}
                label="Show {r.f0} Hz, resonance {r.scale} on the map"
              />
            </span>
          </Row>
        {/each}
      </ol>
    </Collapsible>
  </section>
{/if}

<style>
  /* Closed, the card is as tall as its header, not stretched to the map card beside it (session page, 1280 px). */
  .near:not(:has(:global(details[open]))) {
    align-self: start;
  }
  ol {
    container-type: inline-size;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  @media (max-width: 639px) {
    .locate {
      display: none;
    }
  }
  .start {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--sp-icon);
  }
</style>
