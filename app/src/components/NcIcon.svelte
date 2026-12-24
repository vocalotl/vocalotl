<script lang="ts">
  // The icon of "Not compared": a dashed microphone for another microphone or setup, the two marks with ≠ between them for
  // another text (docs/design/mockups/passage-result.html).
  import EqualNot from '@lucide/svelte/icons/equal-not';
  import ClaimMark from './ClaimMark.svelte';
  import PassageMark from '../design/PassageMark.svelte';
  import type { NotComparable } from '../lib/change';
  import type { PassageId } from '../lib/passages';

  let {
    why,
    from,
    to,
    size = 'md',
  }: {
    why: NotComparable | null;
    from?: PassageId;
    to?: PassageId;
    size?: 'sm' | 'md' | 'lg';
  } = $props();
  // the two marks of another text, smaller than the single one they stand for
  const MARK = { sm: 20, md: 22, lg: 25 };
  const mark = $derived(MARK[size]);
</script>

{#if why === 'text'}
  <span class="nc" data-testid="nc-text">
    <PassageMark id={from} size={mark} />
    <EqualNot size={16} aria-hidden="true" />
    <PassageMark id={to} size={mark} />
  </span>
{:else}
  <ClaimMark verdict="nocomp" {size} />
{/if}

<style>
  .nc {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    flex: none;
    color: var(--text-muted);
  }
</style>
