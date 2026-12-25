<script lang="ts">
  // A link that stands alone, not in a sentence. `back` has its arrow in front, `onward` behind; `away` leaves the app in a
  // new tab and says so. `inline` is a link inside a sentence.
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import type { Snippet } from 'svelte';
  let {
    href,
    kind = 'plain',
    class: cls,
    children,
    ...rest
  }: {
    href: string;
    kind?: 'plain' | 'back' | 'onward' | 'away' | 'inline';
    class?: string;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
  const tab = $derived(
    kind === 'away' ? { target: '_blank', rel: 'noopener noreferrer' } : {},
  );
</script>

<a
  {...rest}
  {...tab}
  {href}
  class={['textlink', kind === 'inline' && 'inline', cls]}
>
  {#if kind === 'back'}
    <ChevronLeft size={16} aria-hidden="true" />
  {/if}
  {@render children()}
  {#if kind === 'onward'}
    <ChevronRight size={16} aria-hidden="true" />
  {:else if kind === 'away'}
    <ExternalLink size={16} aria-hidden="true" />
    <span class="sr-only">, opens a new tab</span>
  {/if}
</a>

<style>
  .textlink {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    min-height: var(--touch);
    color: var(--accent-link);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-decoration: none;
  }
  .inline {
    display: inline;
    min-height: 0;
    font-size: inherit;
    font-weight: inherit;
    text-decoration: underline;
  }
  .textlink > :global(svg.lucide) {
    flex: none;
    width: var(--icon-sm);
    height: var(--icon-sm);
  }
  .textlink:hover {
    text-decoration: underline;
  }
  .inline:hover {
    text-decoration-thickness: 2px;
  }
</style>
