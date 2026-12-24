<script lang="ts">
  // One measured value of a session: the number, where it is next to the two comparison groups, its 95% range and the
  // distribution strip. Without a value: what is missing (`missing`).
  import type { Component, Snippet } from 'svelte';
  import { groupBands } from '../lib/bands';
  import type { Reference } from '../lib/reference';
  import { verdict, verdictGroups, VERDICT_LABEL } from '../lib/sessionview';
  import Card from '../design/Card.svelte';
  import Badge from '../design/Badge.svelte';
  import Metric from '../design/Metric.svelte';
  import DistStrip from './DistStrip.svelte';

  let {
    metric,
    name,
    icon: Icon,
    unit,
    format,
    value,
    ci = null,
    p90,
    noteName,
    missing,
    compared = true,
    reference,
    children,
    ...rest
  }: {
    metric: 'f0' | 'scale';
    name: string;
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    unit: string;
    format: (v: number) => string;
    value: number;
    ci?: [number, number] | null;
    /** The level the highest 10% is above. */
    p90?: number;
    /** The nearest note, in a box after the unit. */
    noteName?: string;
    missing?: { headline: string; line: string } | null;
    reference: Reference | null;
    /** False where the page rejects the value: no female or male verdict, and the strip's marker is hollow. */
    compared?: boolean;
    /** A line between the number and its range. */
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
  const id = $props.id();
  const female = $derived(groupBands(reference, 'F', metric));
  const male = $derived(groupBands(reference, 'M', metric));
  const measured = $derived(Number.isFinite(value));
  const where = $derived(
    compared && measured ? verdict(value, female, male) : null,
  );
</script>

<Card as="section" aria-labelledby={id} {...rest}>
  <div class="body">
    <Metric
      {id}
      label={name}
      icon={Icon}
      {unit}
      value={measured ? format(value) : undefined}
      range={ci ? `${format(ci[0])}–${format(ci[1])} ${unit}` : undefined}
      verdict={
        where
          ? { groups: verdictGroups(where), text: VERDICT_LABEL[where] }
          : undefined
      }
      missing={
        missing
          ? { ...missing, testid: `${rest['data-testid']}-missing` }
          : undefined
      }
      {children}
      after={noteName ? note : undefined}
      more={p90 !== undefined ? high : undefined}
    />
    {#if measured}
      <div class="strip">
        <DistStrip
          {metric}
          {reference}
          {value}
          {ci}
          {p90}
          labels
          label={name}
          {female}
          {male}
          hollow={!compared}
        />
      </div>
    {/if}
  </div>
</Card>

{#snippet note()}
  <Badge title="Nearest note">{noteName}</Badge>
{/snippet}

{#snippet high()}
  <span title="Highest 10% above">p90 {format(p90 as number)} {unit}</span>
{/snippet}

<style>
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .strip {
    min-width: 0;
  }
</style>
