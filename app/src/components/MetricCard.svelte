<script lang="ts">
  // One measured value of a session: the number, where it is next to the two comparison groups, its 95% range and the
  // distribution strip. Without a value: what is missing (`missing`).
  import type { Component, Snippet } from 'svelte';
  import { groupBands } from '../lib/bands';
  import type { Reference } from '../lib/reference';
  import { verdict, verdictGroups, VERDICT_LABEL } from '../lib/sessionview';
  import Card from '../design/Card.svelte';
  import GroupMark from '../design/GroupMark.svelte';
  import ValuePill from '../design/ValuePill.svelte';
  import DistStrip from './DistStrip.svelte';
  import MoveHorizontal from '@lucide/svelte/icons/move-horizontal';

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
    /** False where the page rejects the value: the number is printed, not placed among the voices. */
    compared?: boolean;
    /** A line between the number and its range. */
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
  const id = $props.id();
  const female = $derived(groupBands(reference, 'F', metric));
  const male = $derived(groupBands(reference, 'M', metric));
  const where = $derived(compared ? verdict(value, female, male) : null);
</script>

<Card as="section" aria-labelledby={id} {...rest}>
  <div class="metric">
    <div class="label" {id}><Icon size={16} aria-hidden="true" />{name}</div>
    {#if Number.isFinite(value)}
      <div class="top">
        <span class="val num">{format(value)}</span
        ><span class="unit">{unit}</span>
        {#if noteName}
          <ValuePill title="Nearest note">{noteName}</ValuePill>
        {/if}
        <span class="spacer"></span>
        {#if where}
          <span
            class="verdict"
            class:f={where === 'female'}
            class:m={where === 'male'}
          >
            {#each verdictGroups(where) as group (group)}
              <GroupMark {group} />
            {/each}
            {VERDICT_LABEL[where]}
          </span>
        {/if}
      </div>
      {@render children?.()}
      <div class="ci num">
        {#if ci}
          <span class="rg" title="95% range"
            ><MoveHorizontal size={16} aria-hidden="true" />{format(ci[0])}–{
            format(ci[1])} {unit}</span
          >
        {/if}
        {#if p90 !== undefined}
          <span title="Highest 10% above">p90 {format(p90)} {unit}</span>
        {/if}
      </div>
      {#if compared}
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
          />
        </div>
      {/if}
    {:else if missing}
      <p class="miss" data-testid="{rest['data-testid']}-missing">
        {missing.headline}
      </p>
      <p class="muted">{missing.line}</p>
    {/if}
  </div>
</Card>

<style>
  .spacer {
    flex: 1;
  }
  .metric {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .label {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-weight: var(--fw-semibold);
    color: var(--text-muted);
    font-size: var(--fs-sm);
    text-transform: uppercase;
    letter-spacing: var(--tracking-label);
  }
  .top {
    display: flex;
    align-items: baseline;
    gap: var(--sp-2);
    flex-wrap: wrap;
  }
  .val {
    font-family: var(--font-display);
    font-size: var(--fs-4xl);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-none);
    letter-spacing: var(--tracking-metric);
  }
  .unit {
    font-size: var(--fs-lg);
    color: var(--text-muted);
    font-weight: var(--fw-medium);
  }
  .verdict {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--text-muted);
  }
  .verdict.f {
    color: var(--female-text);
  }
  .verdict.m {
    color: var(--male-text);
  }
  .ci {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-4);
    font-size: var(--fs-sm);
    color: var(--text-muted);
  }
  .rg {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
  }
  .miss {
    margin: 0;
    font-weight: var(--fw-semibold);
  }
  .strip {
    min-width: 0;
  }
  @media (max-width: 639px) {
    .val {
      font-size: var(--fs-3xl);
    }
  }
</style>
