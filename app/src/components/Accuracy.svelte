<script lang="ts">
  // "How accurate is it?" (`#/accuracy` and its six pages; docs/design/mockups/accuracy-2.html).
  import { tick, type Component } from 'svelte';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import Badge from '../design/Badge.svelte';
  import FitHeadings from '../design/FitHeadings.svelte';
  import PageHead from '../design/PageHead.svelte';
  import HeardAs from './accuracy/HeardAs.svelte';
  import Live from './accuracy/Live.svelte';
  import Overview from './accuracy/Overview.svelte';
  import Pitch from './accuracy/Pitch.svelte';
  import References from './accuracy/References.svelte';
  import Resonance from './accuracy/Resonance.svelte';
  import Weight from './accuracy/Weight.svelte';
  import { backOf, PAGES, pageOf, type Page } from '../lib/accuracy';
  import { GROUPS } from '../lib/references';
  import { paramOf, router } from '../lib/router.svelte';

  const page = $derived(pageOf(router.hash));
  const back = $derived(backOf(page));
  const VIEWS: Record<Exclude<Page, 'references'>, Component> = {
    overview: Overview,
    'heard-as': HeardAs,
    pitch: Pitch,
    resonance: Resonance,
    'weight-and-breathiness': Weight,
    live: Live,
  };

  let h1 = $state<HTMLElement>();
  $effect(() => {
    void page;
    // after the app has put the focus on the page as a whole; a source link moves it on to its entry
    const ref = paramOf(router.hash, 'ref');
    if (!GROUPS.some((g) => g.refs.some((r) => r.id === ref)))
      void tick().then(() => h1?.focus({ preventScroll: true }));
  });
</script>

<FitHeadings>
  <div class="acc">
    <PageHead title={PAGES[page]} {back} bind:el={h1}>
      {#snippet beside()}
        {#if page === 'heard-as'}
          <Badge kind="accent" large icon={FlaskConical}
            >Still being tested</Badge
          >
        {/if}
      {/snippet}
    </PageHead>
    {#if page === 'references'}
      <References here={paramOf(router.hash, 'ref')} />
    {:else}
      {@const View = VIEWS[page]}
      <View />
    {/if}
  </div>
</FitHeadings>

<style>
  .acc {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    max-width: 720px;
    width: 100%;
    margin: 0 auto;
    overflow-wrap: break-word;
  }
  .acc :global(:is(p, ul, dl, dd)) {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .acc :global(.card) {
    min-width: 0;
  }
  .acc :global(dl.ab) {
    margin-top: var(--sp-3);
  }
  .acc :global(.heading.srch) {
    margin-top: var(--sp-5);
  }
  .acc :global(.top2) {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-1) var(--sp-2);
    margin: var(--sp-3) 0 var(--sp-4);
  }
  .acc :global(.tx) {
    max-width: 36rem;
  }
  .acc :global(:is(.tx + .tx, .bars + .tx, .rl + .tx, .cap + .tx)) {
    margin-top: var(--sp-4);
  }
  .acc :global(.heading + .tx) {
    margin-top: var(--sp-2);
  }
  .acc
    :global(
      :is(.tx + .bars, .tx + .dotcount, .top2 + .bars, .refs + .btn, .tx + .own)
    ) {
    margin-top: var(--sp-4);
  }
  .acc :global(.cap) {
    margin-top: var(--sp-2);
  }
  .acc :global(.bh) {
    margin: var(--sp-5) 0 var(--sp-3);
  }
  .acc :global(.hero) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--sp-5) var(--sp-8);
    align-items: center;
  }
  .acc :global(.two) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--sp-4);
  }
  .acc :global(.own) {
    align-self: flex-start;
    margin-top: var(--sp-4);
  }
  .acc :global(.open2) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--sp-4) var(--sp-6);
  }
  .acc :global(.heading.what) {
    margin-bottom: var(--sp-4);
  }
  .acc :global(.list) {
    container-type: inline-size;
  }
  .acc :global(.heading.listhead) {
    padding: var(--sp-5) var(--sp-5) var(--sp-3);
  }
  .acc :global(.refs > li) {
    padding: var(--sp-4) 0 var(--sp-2);
  }
  .acc :global(.refs > li:first-child) {
    padding-top: 0;
  }
  @media (max-width: 899px) {
    .acc :global(:is(.two, .hero)) {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 639px) {
    .acc {
      gap: var(--sp-4);
    }
    .acc :global(.open2) {
      grid-template-columns: minmax(0, 1fr);
    }
    .acc :global(.heading.listhead) {
      padding: var(--sp-4) var(--sp-4) var(--sp-3);
    }
  }
</style>
