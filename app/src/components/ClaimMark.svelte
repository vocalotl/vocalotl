<script lang="ts">
  // The icon of one claim (docs/design/mockups progress.html?v=): an arrow for a clear change, "=" for no clear change,
  // a dashed microphone for "not compared" (another microphone), a crossed "=" when a recording problem leaves the measure out. The meaning is in the shape, never in the colour alone.
  import MoveUpRight from '@lucide/svelte/icons/move-up-right';
  import MoveDownRight from '@lucide/svelte/icons/move-down-right';
  import Equal from '@lucide/svelte/icons/equal';
  import Mic from '@lucide/svelte/icons/mic';
  import EqualNot from '@lucide/svelte/icons/equal-not';
  import type { Verdict } from '../lib/claims';

  /** 28 px in a line of words, 40 px in a card, 44 px heading a page. */
  const PX = { sm: 28, md: 40, lg: 44 };
  let {
    verdict,
    size = 'md',
  }: { verdict: Verdict | 'nocomp'; size?: keyof typeof PX } = $props();
</script>

<span
  class="mark"
  class:clear={verdict === 'up' || verdict === 'down'}
  class:nc={verdict === 'nocomp' || verdict === 'excluded'}
  style:--sz="{PX[size]}px"
>
  {#if verdict === 'up'}
    <MoveUpRight size={20} aria-hidden="true" />
  {:else if verdict === 'down'}
    <MoveDownRight size={20} aria-hidden="true" />
  {:else if verdict === 'nocomp'}
    <Mic size={20} aria-hidden="true" />
  {:else if verdict === 'excluded'}
    <EqualNot size={20} aria-hidden="true" />
  {:else}
    <Equal size={20} aria-hidden="true" />
  {/if}
</span>

<style>
  .mark {
    display: grid;
    place-items: center;
    width: var(--sz);
    height: var(--sz);
    border-radius: var(--r-md);
    flex: none;
    background: var(--surface-2);
    color: var(--text-muted);
  }
  .clear {
    background: var(--accent-soft);
    color: var(--accent-link);
  }
  .nc {
    border: 1.5px dashed var(--border-strong);
  }
</style>
