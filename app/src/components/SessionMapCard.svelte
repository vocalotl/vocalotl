<script lang="ts">
  // The map preview of a session page: this session among the comparison voices, with a link to the map focused on it.
  import type { MapUser } from '../lib/mapgeom';
  import { REASON_TEXT } from '../lib/quality';
  import type { Reference } from '../lib/reference';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import GroupMark from '../design/GroupMark.svelte';
  import Legend from '../design/Legend.svelte';
  import VoiceMap from './VoiceMap.svelte';
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import MapIcon from '@lucide/svelte/icons/map';

  let {
    title,
    href,
    reference,
    user,
    youLabel,
  }: {
    title: string;
    href: string;
    reference: Reference | null;
    user: MapUser;
    youLabel: string;
  } = $props();
  const id = $props.id();

  const EMPTY: Reference = {
    n: 0,
    f0: [],
    scale: [],
    label: [],
    corpus: [],
  };
</script>

<Card as="section" aria-labelledby={id}>
  <CardHead icon={MapIcon} {title} {id}>
    {#snippet end()}
      <a class="explore" {href} data-testid="explore-map"
        >Explore map<ArrowUpRight size={16} aria-hidden="true"
      /></a>
    {/snippet}
  </CardHead>
  <VoiceMap
    reference={reference ?? EMPTY}
    {user}
    variant="preview"
    {href}
    {youLabel}
  />
  {#if user.why}
    <p class="small muted" data-testid="not-placed">
      {REASON_TEXT[user.why]}, so you are not on the map.
    </p>
  {/if}
  <Legend size="xs" above={2}>
    <li><GroupMark group="female" />Female</li>
    <li><GroupMark group="male" />Male</li>
    {#if !user.why}
      <li><GroupMark group="you" />&nbsp;{youLabel}</li>
    {/if}
  </Legend>
</Card>

<style>
  .explore {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    min-height: var(--touch);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-decoration: none;
  }
  .explore:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
</style>
