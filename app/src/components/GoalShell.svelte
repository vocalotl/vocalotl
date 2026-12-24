<script lang="ts">
  // Focus-mode frame of the goal screens: header (close or back, steps or a title), a centred column, a dock with the one
  // main action. Mockups: docs/design/mockups/goal-start.html, goal-edit.html.
  import { onMount, type Snippet } from 'svelte';
  import Dock from '../design/Dock.svelte';
  import FocusHeader from '../design/FocusHeader.svelte';
  import { media } from '../lib/media.svelte';
  let {
    steps = [],
    current = 0,
    title,
    onclose,
    closeLabel,
    wide = false,
    children,
    dock,
  }: {
    steps?: string[];
    current?: number;
    title?: string;
    onclose: () => void;
    closeLabel?: string;
    wide?: boolean;
    children: Snippet;
    dock: Snippet;
  } = $props();
  let main: HTMLElement | undefined = $state();
  onMount(() => main?.focus());
</script>

<FocusHeader {steps} {current} {title} {onclose} {closeLabel} />
<main
  class="stack gmain"
  class:wide
  class:compact={media.compact}
  id="main"
  tabindex="-1"
  bind:this={main}
>
  {@render children()}
</main>
<Dock label="Actions">
  <div class="act">{@render dock()}</div>
</Dock>

<style>
  .gmain {
    width: 100%;
    max-width: 880px;
    margin: 0 auto;
    padding: var(--sp-8) var(--sp-6) 10rem;
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  .gmain.wide {
    max-width: 1160px;
  }
  .gmain > :global(*) {
    margin-top: 0;
  }
  .gmain.compact {
    padding: var(--sp-5) var(--sp-4) 9.375rem;
  }
  .gmain:focus {
    outline: none;
  }
  .act {
    display: grid;
    width: 100%;
    max-width: 420px;
    margin: 0 auto;
  }
</style>
