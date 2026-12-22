<script lang="ts">
  // The change between two sessions in one line per part, or the reason they are not compared.
  import { claimsFor } from '../lib/claims';
  import { sessionDay } from '../lib/dates';
  import { media } from '../lib/media.svelte';
  import { reasonText } from '../lib/notcompared';
  import { passageOf } from '../lib/passages';
  import type { ComparePair } from '../lib/sessionview';
  import ClaimMark from './ClaimMark.svelte';
  import ClaimsHow from './ClaimsHow.svelte';
  import NcIcon from './NcIcon.svelte';

  let { pair }: { pair: ComparePair } = $props();
  const claims = $derived(claimsFor(pair.from, pair.to));
</script>

<section class="cmp" id="cmp" aria-label={pair.label} data-testid="compare">
  <div class="h">
    {pair.label}
    {#if media.compact}
      &nbsp;·&nbsp;
    {:else}
      <br />
    {/if}
    <span class="muted fw4">{sessionDay(pair.other.createdAt)}</span>
  </div>
  {#if !claims.comparable}
    <div class="m nc" data-testid="compare-nocomp">
      <NcIcon
        why={claims.why}
        from={passageOf(pair.from)}
        to={passageOf(pair.to)}
        size={28}
      />
      <span><b>Not compared</b></span>
      <span class="muted">{reasonText(claims.why)}</span>
    </div>
  {:else}
    {#each [claims.pitch, claims.scale] as c (c.kind)}
      <div
        class="m"
        data-testid={c.kind === 'pitch' ? 'compare-pitch' : 'compare-resonance'}
      >
        <ClaimMark verdict={c.verdict} size={28} />
        <span
          >{c.name} <b>{c.words}</b></span
        >
        {#if c.verdict !== 'missing'}
          <span class="muted">{c.nums}</span>
        {/if}
      </div>
    {/each}
    <ClaimsHow />
  {/if}
</section>

<style>
  .fw4 {
    font-weight: var(--fw-regular, 400);
  }
  .cmp {
    display: grid;
    grid-template-columns: auto 1fr 1fr;
    gap: var(--sp-2) var(--sp-6);
    align-items: center;
    padding: var(--sp-3) var(--sp-5);
    background: var(--surface-2);
    border-radius: var(--r-lg);
    font-size: var(--fs-sm);
  }
  .cmp .h {
    font-weight: var(--fw-semibold);
  }
  .cmp .m {
    display: flex;
    align-items: baseline;
    gap: var(--sp-2);
    flex-wrap: wrap;
  }
  /* "Not compared · reason" is one line on wider screens (session-claim-nocomp-1440): it takes both value columns. */
  .cmp .m.nc {
    grid-column: span 2;
  }
  .cmp .m :global(.ic) {
    color: var(--text-muted);
    align-self: center;
  }
  .cmp b {
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 639px) {
    .cmp {
      grid-template-columns: 1fr;
      padding: var(--sp-3) var(--sp-4);
    }
    .cmp .m .muted {
      flex-basis: 100%;
      /* under the words, past the 28 px mark and its gap (session-claim-nocomp-390) */
      padding-left: calc(28px + var(--sp-2));
    }
    .cmp .m.nc {
      grid-column: auto;
    }
  }
</style>
