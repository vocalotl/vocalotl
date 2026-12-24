<script lang="ts">
  import type { Yours } from '../lib/voicePanel';
  import { REASON_TEXT } from '../lib/quality';
  import { resPct, fmtRes } from '../lib/resonance';
  // The map page body (design v3 step 5): title and view switch, filter chips, the zoomable plot with its toolbar (overview,
  // zoom, reset, find me), the legend, the inspector (side panel or phone sheet) and the table view. `variant="preview"` is
  // the static embed (click opens #/map).
  import { onMount, tick, untrack } from 'svelte';
  import { type Hit, type MapPast, type MapUser } from '../lib/mapgeom';
  import {
    ALL_ON,
    chipCounts,
    visibleMask,
    type Filters,
  } from '../lib/mapfilter';
  import type { Reference } from '../lib/reference';
  import { media } from '../lib/media.svelte';
  import IconButton from '../design/IconButton.svelte';
  import Card from '../design/Card.svelte';
  import GroupMark from '../design/GroupMark.svelte';
  import Segmented from '../design/Segmented.svelte';
  import MapPlot from './MapPlot.svelte';
  import MapFilters from './MapFilters.svelte';
  import MapInspector from './MapInspector.svelte';
  import MapOverview from './MapOverview.svelte';
  import MapList from './MapList.svelte';
  import { crossesMiddle } from '../lib/heard';
  import type { YourHeard } from '../lib/perception';
  import { perception } from '../lib/perceptionStore.svelte';
  import { goalState, setGoal } from '../lib/goalStore.svelte';
  import { targetBand, toggleFav } from '../lib/goal';
  import Star from '@lucide/svelte/icons/star';
  import Tag from '@lucide/svelte/icons/tag';
  import MapIcon from '@lucide/svelte/icons/map';
  import ListIcon from '@lucide/svelte/icons/list';
  import ZoomIn from '@lucide/svelte/icons/zoom-in';
  import Plus from '@lucide/svelte/icons/plus';
  import Minus from '@lucide/svelte/icons/minus';
  import Reset from '@lucide/svelte/icons/rotate-ccw';
  import Locate from '@lucide/svelte/icons/locate-fixed';
  import { player } from '../lib/player.svelte';

  let {
    reference: given_ref,
    user: given,
    past = [],
    variant = 'full',
    href = '#/map',
    youLabel,
    measured,
    focusVoice = null,
    start = null,
    you = undefined,
  }: {
    reference: Reference;
    user?: MapUser;
    /** Earlier sessions, oldest first, drawn as a faded trail to you. */
    past?: MapPast[];
    /** `preview`: static, no zoom or controls, a click opens the Map page. */
    variant?: 'full' | 'preview';
    /** Where a click on the preview goes (the Map focused on a session: `#/map?session=<id>`). */
    href?: string;
    /** A short label drawn next to your point in the preview (the session's date). */
    youLabel?: string;
    /** Your recording of the focused session is stored on this device ("Me, then this voice"). */
    /** The measurements of your latest result. */
    measured?: Yours;
    /** Clip name of a reference voice to select and centre on arrival (`#/map?voice=<clip>`). */
    focusVoice?: string | null;
    /** Where you started (the goal's start session). */
    start?: { f0: number; scale: number } | null;
    /** How your shown session may be heard (the caller passes it only while shown everywhere). */
    you?: YourHeard;
  } = $props();
  // The table arrives as deep reactive state from the app; the map reads it thousands of times per frame, so it works on a
  // plain copy.
  const reference = $derived($state.snapshot(given_ref) as Reference);
  // With a pitch you are compared (the list, the inspector): by pitch alone where the page rejects the resonance.
  const near = $derived(given && Number.isFinite(given.f0) ? given : undefined);
  // No pitch (too little steady voice) or no resonance: you are not placed on the map, with a note.
  const user = $derived(
    given && Number.isFinite(given.f0) && Number.isFinite(given.scale)
      ? given
      : undefined,
  );
  const trail = $derived(
    user
      ? past.filter((p) => Number.isFinite(p.f0) && Number.isFinite(p.scale))
      : [],
  );
  const VIEWS = [
    { id: 'plot', label: 'Map', icon: MapIcon },
    { id: 'list', label: 'List', icon: ListIcon },
  ];
  const GROUPS = [
    { label: 'F', name: 'Female' },
    { label: 'M', name: 'Male' },
  ];

  let filters = $state<Filters>({ ...ALL_ON });
  // Gender labels are on unless switched off; the label-free view draws every voice as one grey dot.
  let labels = $state(true);
  let showTarget = $state(true);
  // Heard-as: gone from the map with the estimate once that is hidden; your own only while it is shown everywhere.
  const heard = $derived(
    perception.setting === 'off' ? undefined : reference.heard,
  );
  const yours = $derived(
    heard && (near || measured) && perception.setting === 'on'
      ? you
      : undefined,
  );
  let between = $state(false);
  const goal = $derived(goalState.goal);
  const favClips = $derived(new Set(goal?.favs ?? []));
  const favIdx = $derived(
    (goal?.favs ?? [])
      .map((c) => reference.clip?.indexOf(c) ?? -1)
      .filter((i) => i >= 0),
  );
  const tf = $derived(targetBand(goal, 'f0'));
  const ts = $derived(targetBand(goal, 'sc'));
  const hasTarget = $derived(!!tf || !!ts);
  const mask = $derived(visibleMask(reference, filters, favClips));
  const counts = $derived(chipCounts(reference, filters));
  const inBetweenShown = $derived(
    heard
      ? mask.flatMap((on, i) => (on && crossesMiddle(heard, i) ? [i] : []))
      : [],
  );
  const toggleStar = (clip: string) => {
    if (goal && clip) setGoal(toggleFav(goal, clip));
  };

  let selected = $state<Hit | null>(null);
  let view = $state<'plot' | 'list'>('plot');
  let plot: MapPlot | undefined = $state();
  let inspector: MapInspector | undefined = $state();
  let inspectorH = $state(0);
  let zoomK = $state(1);
  let inView = $state(0);
  let zoomed = $state(false);
  // The rings would fight the label colours, so the chip comes with the label-free plot.
  const chip = $derived(!!heard && !labels && view === 'plot');
  const rings = $derived(chip && between ? inBetweenShown : null);
  let viewport = $state({ x0: 0, y0: 0, x1: 1, y1: 1 });

  const GROUP_NAME = (i: number) =>
    labels
      ? (GROUPS.find((g) => g.label === reference.label[i])?.name ??
        'Comparison voice')
      : 'Comparison voice';
  // "Female, LibriSpeech": the corpus part is left out (with its comma) when the table has none.
  const describeVoice = (i: number) =>
    [GROUP_NAME(i), reference.corpus?.[i]].filter(Boolean).join(', ');
  const fmtResCi = (c: [number, number] | null) =>
    c ? ` (95% range ${resPct(c[0])} to ${resPct(c[1])})` : '';
  const fmtCi = (c: [number, number] | null, d: number) =>
    c ? ` (95% range ${c[0].toFixed(d)} to ${c[1].toFixed(d)})` : '';
  // read out when the selection changes (the visible panel is not a live region)
  const status = $derived.by(() => {
    if (!selected) return '';
    if (selected.kind === 'you' && user)
      return `You: ${user.f0.toFixed(0)} Hz, resonance ${fmtRes(user.scale)}. Pitch${fmtCi(user.f0Ci, 0)}; resonance${fmtResCi(user.ci)}`;
    const i = selected.index;
    const ringed =
      rings && crossesMiddle(heard, i) ? '. Heard as ambiguous' : '';
    return `${reference.f0[i].toFixed(0)} Hz, resonance ${fmtRes(reference.scale[i])}. ${describeVoice(i)}${ringed}`;
  });
  const n = (v: number) => v.toLocaleString('en');

  // The play buttons of the voice shown go with it: its clip must not play on without one.
  $effect(() => {
    const clip =
      selected?.kind === 'ref' ? reference.clip?.[selected.index] : undefined;
    untrack(() => {
      if (player.current && player.current !== clip) player.stop();
    });
  });
  function pick(i: number) {
    selected = { kind: 'ref', index: i };
    void tick().then(() => plot?.locate(i));
  }
  // `#/map?voice=<clip>`: that voice selected and centred, as soon as the table and the plot are there
  let focused = false;
  $effect(() => {
    if (focused || !focusVoice || !reference.n || !plot) return;
    const i = reference.clip?.indexOf(focusVoice) ?? -1;
    focused = true;
    if (i >= 0) pick(i);
  });
  onMount(() => () => (focused = false));
  let list: MapList | undefined = $state();
  // focus returns to where the voice was opened: the map, or its row in the list
  const closeInspector = () => {
    const i = selected?.kind === 'ref' ? selected.index : -1;
    selected = null;
    if (view === 'plot') plot?.focus();
    else void tick().then(() => list?.focusVoice(i));
  };
</script>

{#if variant === 'preview'}
  <div class="preview">
    <MapPlot
      {reference}
      {user}
      past={trail}
      {mask}
      selected={null}
      onselect={() => {}}
      interactive={false}
      preview
      {youLabel}
      describe={describeVoice}
    />
    <!-- an empty link laid over the plot: its name is its label, not the plot's tick numbers -->
    <a class="cover" {href} aria-label="Open the map"></a>
  </div>
{:else}
  <!-- on a phone the end of the page scrolls clear of the sheet -->
  <div
    class="map"
    style:padding-bottom={
      media.compact && inspectorH ? `${inspectorH}px` : null
    }
  >
    <header class="pagehead">
      <h1>Map</h1>
      <span class="sub" data-testid="inview">
        {n(view === 'plot' ? inView : counts.shown)} of {n(counts.total)} voices
        {view === 'plot' ? 'in view' : 'shown'}
      </span>
      <span class="spacer"></span>
      <Segmented label="View" bind:value={view} options={VIEWS} />
    </header>
    {#if given && !user}
      <p class="small muted" role="note" data-testid="not-placed">
        {
          near?.why
            ? `${REASON_TEXT[near.why]}, so you are not on the map.`
            : 'Your pitch could not be measured, so you are not on the map.'
        }
      </p>
    {:else if !user}
      <p class="small muted">
        Make a recording to see where you are on the map.
      </p>
    {/if}
    <MapFilters
      bind:filters
      {counts}
      bind:labels
      bind:showTarget
      {hasTarget}
      favCount={goal ? favIdx.length : null}
      bind:between
      betweenCount={chip ? inBetweenShown.length : null}
    />
    {#if labels}
      <p class="src xs muted" role="note" data-testid="labels-note">
        <Tag size={14} aria-hidden="true" />Labels from the datasets. Not used
        for your goal.
      </p>
    {/if}
    <p class="sr-only" aria-live="polite" data-testid="shown">
      Showing {counts.shown} of {counts.total} voices
    </p>
    <p class="sr-only" role="status">{status}</p>

    {#if view === 'plot'}
      <Card
        as="section"
        class="mapcard"
        aria-label="Voice map, zoomed {zoomK.toFixed(1)} times"
      >
        <div class="maptools">
          <div class="ov">
            <MapOverview {reference} {mask} {user} past={trail} {viewport} />
          </div>
          <span class="badge" data-testid="zoom-badge"
            ><ZoomIn size={12} aria-hidden="true" />{zoomK.toFixed(1)}×</span
          >
          <span class="xs muted phone-only">{n(inView)} in view</span>
          <span class="xs muted desk-only"
            >Drag to move the map. Scroll or pinch to zoom.</span
          >
          <div class="ctrls" role="group" aria-label="Zoom">
            <IconButton
              icon={Plus}
              boxed
              label="Zoom in"
              shortcut="+"
              aria-disabled={zoomK >= 11.99}
              onclick={() => plot?.zoomIn()}
            />
            <IconButton
              icon={Minus}
              boxed
              label="Zoom out"
              shortcut="−"
              aria-disabled={zoomK <= 1.01}
              onclick={() => plot?.zoomOut()}
            />
            <IconButton
              icon={Reset}
              size={18}
              boxed
              label="Reset view"
              shortcut="0"
              aria-disabled={!zoomed}
              onclick={() => plot?.resetView()}
            />
            {#if user}
              <IconButton
                icon={Locate}
                size={18}
                boxed
                label="Find me"
                onclick={() => plot?.findMe()}
              />
            {/if}
          </div>
        </div>
        <MapPlot
          bind:this={plot}
          {reference}
          {user}
          past={trail}
          {mask}
          {selected}
          onselect={(h) => (selected = h)}
          describe={describeVoice}
          {labels}
          goal={showTarget && hasTarget ? { f0: tf, sc: ts } : null}
          {start}
          favs={favIdx.filter((i) => mask[i])}
          {rings}
          edges={() => inspector?.edges()}
          edgesMoved={inspectorH}
          bind:zoomK
          bind:inView
          bind:viewport
          bind:zoomed
        />
      </Card>
      <ul class="legend" aria-label="Legend">
        {#if labels}
          <li><GroupMark group="female" />Female (label)</li>
          <li><GroupMark group="male" />Male (label)</li>
        {:else if rings}
          <li>
            <svg width="12" height="12" aria-hidden="true">
              <circle
                cx="6"
                cy="6"
                r="4.5"
                fill="var(--surface)"
                stroke="var(--text)"
                stroke-width="2"
              /></svg
            >Heard as ambiguous
          </li>
          <li>
            <svg width="10" height="10" aria-hidden="true">
              <circle
                cx="5"
                cy="5"
                r="4"
                fill="var(--text-muted)"
                fill-opacity=".55"
              /></svg
            >Other voices
          </li>
        {:else}
          <li>
            <svg width="10" height="10" aria-hidden="true">
              <circle
                cx="5"
                cy="5"
                r="4"
                fill="var(--text-muted)"
                fill-opacity=".55"
              /></svg
            >Comparison voice
          </li>
        {/if}
        {#if user}
          <li><GroupMark group="you" />&nbsp;You (dashed line: 95% range)</li>
        {/if}
        {#if start}
          <li>
            <svg width="12" height="12" aria-hidden="true">
              <path
                d="M6 1L11 6L6 11L1 6Z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
              /></svg
            >Start
          </li>
        {/if}
        {#if hasTarget && showTarget}
          <li>
            <svg width="16" height="12" aria-hidden="true">
              <rect
                x="1"
                y="1"
                width="14"
                height="10"
                rx="2"
                fill="none"
                stroke="var(--accent-data)"
                stroke-width="1.5"
                stroke-dasharray="3 2"
              /></svg
            >Your target
          </li>
        {/if}
        {#if favIdx.length}
          <li><Star size={14} aria-hidden="true" />Favourite</li>
        {/if}
        {#if trail.some((p) => p.id)}
          <li>
            <svg width="14" height="10" aria-hidden="true">
              <path
                d="M7 1L12 5L7 9L2 5Z"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
              /></svg
            >Earlier sessions, click to open
          </li>
        {/if}
      </ul>
    {:else}
      <MapList
        bind:this={list}
        {reference}
        {mask}
        user={near}
        favs={favClips}
        canFav={!!goal}
        {labels}
        {heard}
        you={yours}
        onfav={toggleStar}
        onshow={(i) => {
          view = 'plot';
          // the row's button goes with the list
          void tick().then(() => {
            plot?.focus();
            pick(i);
          });
        }}
      />
    {/if}
  </div>
  <MapInspector
    bind:this={inspector}
    bind:height={inspectorH}
    {reference}
    user={near}
    {measured}
    {selected}
    sheet={media.compact}
    onclose={closeInspector}
    onpick={pick}
    {labels}
    {heard}
    you={yours}
    highlight={!!rings}
    goal={hasTarget ? { f0: tf, sc: ts } : null}
    isFav={(clip) => favClips.has(clip)}
    onfav={goal ? toggleStar : undefined}
  />
{/if}

<style>
  .map {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .pagehead {
    display: flex;
    align-items: flex-end;
    flex-wrap: wrap;
    gap: var(--sp-4);
  }
  .pagehead h1 {
    margin: 0;
  }
  .sub {
    color: var(--text-muted);
    font-size: var(--fs-sm);
    padding-bottom: 2px;
  }
  .src {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .spacer {
    flex: 1;
  }
  p {
    margin: 0;
  }
  .xs {
    font-size: var(--fs-xs);
  }
  .muted {
    color: var(--text-muted);
  }
  .map > :global(.mapcard) {
    position: relative;
    padding: var(--sp-3);
  }
  .maptools {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-1) var(--sp-2) var(--sp-3);
    margin-bottom: var(--sp-2);
    border-bottom: 1px solid var(--border);
  }
  .ctrls {
    display: flex;
    gap: var(--sp-1);
    margin-left: auto;
  }
  .badge {
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    height: 24px;
    padding: 0 var(--sp-2);
    border-radius: var(--r-full);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    font-variant-numeric: tabular-nums;
    background: var(--surface-2);
    color: var(--text-muted);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-sm);
    color: var(--text-muted);
  }
  .legend li {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
  }
  .preview {
    position: relative;
    display: block;
    border-radius: var(--r-sm);
    transition: box-shadow var(--dur-base) var(--ease-standard);
  }
  .cover:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
  .cover {
    position: absolute;
    inset: 0;
    border-radius: var(--r-sm);
  }
  .preview:hover {
    box-shadow: var(--elev-2);
  }
  .phone-only {
    display: none;
  }
  @media (max-width: 639px) {
    .desk-only,
    .ov {
      display: none;
    }
    .phone-only {
      display: inline;
    }
    .sub {
      display: none;
    }
    .spacer {
      display: none;
    }
    .pagehead {
      flex-wrap: nowrap;
      align-items: center;
      gap: var(--sp-3);
    }
    .pagehead h1 {
      font-size: var(--fs-xl);
    }
    .map > :global(.mapcard) {
      padding: var(--sp-2);
    }
    .maptools {
      flex-wrap: wrap; /* at 320 px the badge, the count and four 44 px buttons do not fit one row */
      row-gap: var(--sp-2);
      padding: 0 0 var(--sp-2);
    }
    .map {
      gap: var(--sp-3);
    }
  }
</style>
