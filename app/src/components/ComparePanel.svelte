<script lang="ts">
  // The change between two sessions in one line per part, or the reason they are not compared.
  import { claimsFor } from '../lib/claims';
  import { sessionDay } from '../lib/dates';
  import { media } from '../lib/media.svelte';
  import { reasonText } from '../lib/notcompared';
  import type { ComparePair } from '../lib/sessionview';
  import Compare from '../design/Compare.svelte';
  import CompareRow from '../design/CompareRow.svelte';
  import ClaimMark from './ClaimMark.svelte';
  import ClaimsHow from './ClaimsHow.svelte';
  import NcIcon from './NcIcon.svelte';

  let { pair }: { pair: ComparePair } = $props();
  const claims = $derived(claimsFor(pair.from, pair.to));
</script>

<Compare
  label={pair.label}
  note={sessionDay(pair.other.createdAt)}
  stacked={media.compact}
  id="cmp"
  data-testid="compare"
>
  {#if !claims.comparable}
    <CompareRow wide note={reasonText(claims.why)} data-testid="compare-nocomp">
      {#snippet mark()}
        <NcIcon
          why={claims.why}
          from={pair.from.passage}
          to={pair.to.passage}
          size="sm"
        />
      {/snippet}
      <b>Not compared</b>
    </CompareRow>
  {:else}
    {#each [claims.pitch, claims.scale] as c (c.kind)}
      <CompareRow
        note={c.verdict !== 'missing' ? c.nums : undefined}
        data-testid={c.kind === 'pitch' ? 'compare-pitch' : 'compare-resonance'}
      >
        {#snippet mark()}
          <ClaimMark verdict={c.verdict} size="sm" />
        {/snippet}
        {c.name} <b>{c.words}</b>
      </CompareRow>
    {/each}
    <ClaimsHow />
  {/if}
</Compare>
