<script lang="ts">
  // Focus-mode frame of the Live screen and its target sheet: a header with close, title and the microphone picker; a centred
  // column; a dock at the bottom. Design: docs/design/mockups/live.html.
  import { onMount, type Snippet } from 'svelte';
  import Dock from '../design/Dock.svelte';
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
  <Dock label="Controls" wide>{@render dock()}</Dock>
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
  @media (min-width: 1024px) {
    .pmain {
      max-width: 1040px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .pmain :global(*) {
      transition: none !important;
    }
  }
</style>
