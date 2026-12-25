<script lang="ts">
  // The map preview of a session page: this session among the comparison voices, with a link to the map focused on it.
  import type { MapUser } from '../lib/mapgeom';
  import { REASON_TEXT } from '../lib/quality';
  import type { Reference } from '../lib/reference';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Legend from '../design/Legend.svelte';
  import Mark from '../design/Mark.svelte';
  import TextLink from '../design/TextLink.svelte';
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
  <CardHead icon={MapIcon} {title} {id} endWhole>
    {#snippet end()}
      <TextLink {href} data-testid="explore-map"
        >Explore map<ArrowUpRight size={16} aria-hidden="true"
      /></TextLink>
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
    <li><Mark kind="female" />Female</li>
    <li><Mark kind="male" />Male</li>
    {#if !user.why}
      <li><Mark kind="you" />{youLabel}</li>
    {/if}
  </Legend>
</Card>
