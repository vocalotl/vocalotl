<script lang="ts">
  // One measured value: its name, the number with its unit, and its 95% range. `lg` (48 px, 36 px on a phone) heads a
  // card, `md` (36 px) stands in a list. `after` follows the unit, `verdict` ends that line, `children` sit under it,
  // `more` stands beside the range. Without a value, `missing` says what is missing. Without a `label` the heading above it
  // is the name. With `heading` the name is one of the page's. `live` is the number that runs: 48 px everywhere, its name
  // said by the card's head, muted while it holds no reading (`quiet`).
  import type { Component, Snippet } from 'svelte';
  import MoveHorizontal from '@lucide/svelte/icons/move-horizontal';
  import GroupMark from './GroupMark.svelte';

  let {
    label,
    icon: Icon,
    id,
    heading = false,
    size = 'lg',
    value,
    unit,
    range,
    verdict,
    missing,
    after,
    children,
    more,
    quiet = false,
    testid,
  }: {
    label?: string;
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    /** Id of the name, for a landmark that is named by it. */
    id?: string;
    heading?: boolean;
    size?: 'md' | 'lg' | 'live';
    /** The number as written; none when nothing was measured. */
    value?: string;
    unit?: string;
    /** The 95% range as written, with its unit. */
    range?: string;
    /** The comparison groups the value is next to, and the words for it. */
    verdict?: { groups: ('female' | 'male')[]; text: string };
    missing?: { headline: string; line?: string; testid?: string };
    after?: Snippet;
    children?: Snippet;
    more?: Snippet;
    quiet?: boolean;
    testid?: string;
  } = $props();
  const one = $derived(
    verdict?.groups.length === 1 ? verdict.groups[0] : undefined,
  );
</script>

<div class="metric {size}">
  {#if label}
    <svelte:element this={heading ? 'h3' : 'div'} class="label" {id}>
      {#if Icon}
        <Icon size={16} aria-hidden="true" />
      {/if}
      {label}
    </svelte:element>
  {/if}
  {#if value !== undefined}
    <div class="top">
      <span class={['val num', quiet && 'quiet']} data-testid={testid}
        >{value}</span
      >
      {#if unit}
        <span class="unit">{unit}</span>
      {/if}
      {@render after?.()}
      <span class="spacer"></span>
      {#if verdict}
        <span
          class="verdict"
          class:f={one === 'female'}
          class:m={one === 'male'}
        >
          {#each verdict.groups as group (group)}
            <GroupMark {group} />
          {/each}
          {verdict.text}
        </span>
      {/if}
    </div>
    {@render children?.()}
    {#if range || more}
      <div class="ci num">
        {#if range}
          <span class="rg" title="95% range">
            <MoveHorizontal size={16} aria-hidden="true" />
            <span><span class="sr-only">95% range</span> {range}</span>
          </span>
        {/if}
        {@render more?.()}
      </div>
    {/if}
  {:else if missing}
    <p class="miss" data-testid={missing.testid}>{missing.headline}</p>
    {#if missing.line}
      <p class="muted">{missing.line}</p>
    {/if}
  {/if}
</div>

<style>
  .metric {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  .label {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    margin: 0;
    font-family: var(--font-sans);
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
    font-size: var(--fs-3xl);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-none);
    letter-spacing: var(--tracking-metric);
  }
  .lg .val {
    font-size: var(--fs-4xl);
  }
  .live {
    gap: 0;
  }
  .live .top {
    min-height: 48px;
  }
  .live .val {
    font-size: var(--fs-4xl);
  }
  /* the digits' box grows with the text; this keeps it off what stands over and under it */
  .live::before {
    content: "";
    height: calc(0.25rem - 4px);
  }
  .live::after {
    content: "";
    height: calc(0.75rem - 12px);
  }
  .val.quiet {
    color: var(--text-muted);
  }
  .unit {
    font-size: var(--fs-lg);
    color: var(--text-muted);
    font-weight: var(--fw-medium);
  }
  .spacer {
    flex: 1;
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
  @media (max-width: 639px) {
    .lg .val {
      font-size: var(--fs-3xl);
    }
  }
</style>
