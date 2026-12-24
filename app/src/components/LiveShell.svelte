<script lang="ts">
  // Focus-mode frame of the Live screen and its target sheet: a header with close, title and the microphone picker; a centred
  // column; a dock at the bottom. Design: docs/design/mockups/live.html.
  import { onMount, type Snippet } from 'svelte';
  import FocusHeader from '../design/FocusHeader.svelte';
  import type { MicInfo } from '../lib/micpref';
  import { media } from '../lib/media.svelte';
  let {
    title,
    onclose,
    mic = '',
    mics = [],
    micId,
    micLocked = false,
    onmic,
    onmics,
    tallDock = false,
    children,
    dock,
  }: {
    title?: string;
    onclose: () => void;
    mic?: string;
    mics?: MicInfo[];
    micId?: string;
    micLocked?: boolean;
    onmic?: (id: string) => void;
    onmics?: () => void;
    /** The dock has two rows on a narrow screen: more room under the page. */
    tallDock?: boolean;
    children: Snippet;
    dock?: Snippet;
  } = $props();
  let main: HTMLElement | undefined = $state();
  // the page stays at its top: a plain focus would scroll to the middle of a tall one
  onMount(() => main?.focus({ preventScroll: true }));
</script>

<FocusHeader
  steps={[]}
  {title}
  {onclose}
  closeLabel={undefined}
  mic={mic || 'Microphone'}
  {mics}
  {micId}
  {micLocked}
  {onmic}
  {onmics}
/>
<main
  class="stack pmain"
  class:compact={media.compact}
  class:tall={tallDock}
  id="main"
  tabindex="-1"
  bind:this={main}
>
  {@render children()}
</main>
{#if dock}
  <section class="dock" aria-label="Controls">
    <div class="in" class:two={tallDock}>{@render dock()}</div>
  </section>
{/if}

<style>
  .pmain {
    width: 100%;
    max-width: 640px;
    margin: 0 auto;
    padding: var(--sp-6) var(--sp-6) 10rem;
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .pmain > :global(*) {
    margin-top: 0;
  }
  .pmain.compact {
    padding: var(--sp-5) var(--sp-4) 9.375rem;
  }
  .pmain.compact.tall {
    padding-bottom: 13.125rem;
  }
  .pmain:focus {
    outline: none;
  }
  .dock {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: var(--z-nav);
    background: var(--surface);
    border-top: 1px solid var(--border);
    box-shadow: var(--elev-3);
  }
  .in {
    flex-wrap: wrap;
    max-width: 640px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    gap: var(--sp-5);
    padding: var(--sp-4) var(--sp-6);
  }
  @media (min-width: 1024px) {
    .pmain,
    .in {
      max-width: 1040px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .pmain :global(*),
    .in :global(*) {
      transition: none !important;
    }
  }
  @media (max-width: 639px) {
    .in {
      gap: var(--sp-3);
      padding: var(--sp-3) var(--sp-4);
    }
    .in.two {
      flex-wrap: wrap;
    }
  }
</style>
