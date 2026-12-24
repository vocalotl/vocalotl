<script lang="ts">
  // "How accurate is it?" (`#/accuracy` and its six pages; docs/design/mockups/accuracy-2.html).
  import { tick, type Component } from 'svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import Badge from '../design/Badge.svelte';
  import FitHeadings from '../design/FitHeadings.svelte';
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
    <a class="back" href={back.href}
      ><ArrowLeft size={16} aria-hidden="true" />{back.label}</a
    >
    <div class="ph">
      <h1 tabindex="-1" bind:this={h1}>{PAGES[page]}</h1>
      {#if page === 'heard-as'}
        <Badge kind="accent" icon={FlaskConical}>Still being tested</Badge>
      {/if}
    </div>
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
  .acc :global(:is(h1, h2, h3, p, ul, dl, dd)) {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .acc :global(h2) {
    font-size: var(--fs-lg);
    line-height: var(--lh-tight);
  }
  .acc :global(h3) {
    font-size: var(--fs-md);
    font-family: var(--font-sans);
    letter-spacing: normal;
    line-height: var(--lh-snug);
  }
  h1:focus {
    outline: none;
  }
  h1 {
    font-size: var(--fs-2xl);
    min-width: 0;
  }
  .back,
  .acc :global(.lnk) {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    align-self: flex-start;
    min-height: var(--touch);
    font-weight: var(--fw-semibold);
  }
  .back {
    font-size: var(--fs-sm);
    text-decoration: none;
  }
  .ph {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
    margin-top: calc(var(--sp-4) * -1);
  }
  .acc :global(.card) {
    min-width: 0;
  }
  .acc :global(svg) {
    flex: none;
  }
  .acc :global(dl.ab) {
    margin-top: var(--sp-3);
  }
  .acc :global(h3.srch) {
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
  .acc :global(h2 + .tx) {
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
  .acc :global(.flag) {
    display: flex;
    gap: var(--sp-2);
    align-items: flex-start;
    font-weight: var(--fw-semibold);
  }
  .acc :global(.flag svg) {
    margin-top: 3px;
  }
  .acc :global(.val) {
    font-family: var(--font-display);
    font-size: var(--fs-4xl);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-none);
    letter-spacing: var(--tracking-metric);
  }
  .acc :global(.unit) {
    font-size: var(--fs-lg);
    font-weight: var(--fw-medium);
    color: var(--text-muted);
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
  .acc :global(.ban) {
    display: flex;
    gap: var(--sp-3);
  }
  .acc :global(.ban > svg) {
    color: var(--text-muted);
  }
  .acc :global(.ch) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
    margin-bottom: var(--sp-4);
  }
  .acc :global(.ch .ic) {
    color: var(--text-muted);
  }
  /* the overview */
  .acc :global(.unk) {
    border: 2px solid var(--border-strong);
    box-shadow: none;
  }
  .acc :global(.unk h2) {
    margin-bottom: var(--sp-4);
  }
  .acc :global(.open2) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--sp-4) var(--sp-6);
  }
  .acc :global(.open2 li) {
    display: flex;
    gap: var(--sp-3);
  }
  .acc :global(.open2 svg) {
    color: var(--text-muted);
    margin-top: 1px;
  }
  .acc :global(.list) {
    padding: 0;
    overflow: hidden;
    container-type: inline-size;
  }
  .acc :global(.list h2) {
    padding: var(--sp-5) var(--sp-5) var(--sp-3);
  }
  .acc :global(.list li) {
    border-top: 1px solid var(--border);
  }
  .acc :global(a.mrow) {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
    min-height: 64px;
    padding: var(--sp-4) var(--sp-5);
    color: var(--text);
    text-decoration: none;
  }
  .acc :global(.list a.mrow:hover) {
    background: var(--surface-2);
  }
  .acc :global(.list a.mrow:focus-visible) {
    outline-offset: -3px;
  }
  .acc :global(.mrow > svg) {
    color: var(--text-muted);
  }
  .acc :global(.mrow .ic) {
    display: grid;
    place-items: center;
    flex: none;
    align-self: flex-start;
    width: 36px;
    height: 36px;
    border-radius: var(--r-sm);
    background: var(--surface-2);
    color: var(--text-muted);
  }
  .acc :global(.mrow .t) {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }
  .acc :global(.mrow .wk) {
    display: flex;
    gap: var(--sp-icon);
    color: var(--text-muted);
  }
  .acc :global(.wk svg) {
    margin-top: var(--sp-1);
  }
  /* References */
  .acc :global(.refs li) {
    padding: var(--sp-4) 0 var(--sp-2);
    border-top: 1px solid var(--border);
  }
  .acc :global(.refs li:first-child) {
    border-top: 0;
    padding-top: 0;
  }
  .acc :global(.refs li.here) {
    border-left: 4px solid var(--accent);
    padding-left: var(--sp-3);
  }
  .acc :global(.refs li:focus) {
    outline: none;
  }
  .acc :global(.refs .cit) {
    margin-top: var(--sp-2);
    color: var(--text-muted);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .acc :global(.refs a) {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    min-height: var(--touch);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .acc :global(.own) {
    align-self: flex-start;
    margin-top: var(--sp-4);
  }
  /* large text on a narrow screen: the row's picture makes room for its words */
  @container (max-width: 16rem) {
    .acc :global(.list .ic) {
      display: none;
    }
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
    .ph {
      margin-top: calc(var(--sp-3) * -1);
    }
    .acc :global(.val) {
      font-size: var(--fs-3xl);
    }
    .acc :global(.open2) {
      grid-template-columns: minmax(0, 1fr);
    }
    .acc :global(.list) {
      padding: 0;
    }
    .acc :global(.list h2) {
      padding: var(--sp-4) var(--sp-4) var(--sp-3);
    }
    .acc :global(a.mrow) {
      padding: var(--sp-4);
      gap: var(--sp-3);
    }
  }
</style>
