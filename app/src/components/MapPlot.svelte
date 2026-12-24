<script lang="ts">
  // The pitch x resonance plot: zoom and pan, density regions at low zoom and dots above 2x, Delaunay picking with an
  // overlap chooser, you (diamond plus 95% region), your past sessions as a faded trail, keyboard and zoom controls. What
  // is drawn is worked out in lib/mapplot.ts and lib/mapgeom.ts, zooming is lib/mapzoom.svelte.ts; the filters give `mask`,
  // and the parent owns the selection.
  import { onMount } from 'svelte';
  import {
    densityRegions,
    hitsYou,
    IDENTITY,
    makePicker,
    makeScales,
    PICK_MOUSE,
    PICK_TOUCH,
    SIZE,
    toScreen,
    youEllipse,
    type Hit,
    type MapPast,
    type MapUser,
    type MarkAt,
  } from '../lib/mapgeom';
  import {
    countInView,
    domainText,
    dotLook,
    dotPath,
    groupsFor,
    inGroup,
    linePath,
    mapKey,
    panCell,
    pitchTicks,
    plotBox,
    resonanceTicks,
    revealShift,
    stepVoice,
    tipPlace,
    trailDay,
    viewportOf,
    ZOOM_STEP,
    type Viewport,
  } from '../lib/mapplot';
  import { MapZoom, middleOf } from '../lib/mapzoom.svelte';
  import { player } from '../lib/player.svelte';
  import type { Reference } from '../lib/reference';
  import { fmtRes, resPct } from '../lib/resonance';
  import MapAxes from './MapAxes.svelte';
  import MapChooser from './MapChooser.svelte';
  import MapMark from './MapMark.svelte';
  import MapTip, { type Tip } from './MapTip.svelte';
  import MapTrail from './MapTrail.svelte';
  import MapYou from './MapYou.svelte';

  type Props = {
    reference: Reference;
    user?: MapUser;
    past?: MapPast[];
    /** True for the speakers the filters leave. */
    mask: boolean[];
    selected: Hit | null;
    onselect: (h: Hit | null) => void;
    /** Zoom and pan on (wheel, drag, pinch, keys). Off: static, taps still pick. */
    interactive?: boolean;
    /** Preview: no ticks, no controls, no picking. */
    preview?: boolean;
    /** Zoom factor now (bindable: the toolbar shows it). */
    zoomK?: number;
    /** How many of the filtered voices lie inside the plot now (bindable). */
    inView?: number;
    /** The visible part of the whole map as fractions 0 to 1 of the plot (bindable: the overview draws it). */
    viewport?: Viewport;
    /** The ranges you can see are not the whole map. */
    zoomed?: boolean;
    /** Group and dataset of a voice, for the hover tip and the chooser. */
    describe: (i: number) => string;
    /** Preview only: a short pill below and right of your point (a session's date). */
    youLabel?: string;
    /** Gender labels (the corpus's labels) drawn as colours and shapes; off: every voice is one grey dot. */
    labels?: boolean;
    /** The goal's target area (a null axis: the whole axis) and where you started; both optional. */
    goal?: { f0: [number, number] | null; sc: [number, number] | null } | null;
    start?: { f0: number; scale: number } | null;
    /** Favourite voices (table indices), drawn as stars above everything else. */
    favs?: number[];
    /** Voices to ring as heard as ambiguous (table indices, already filtered); null: the highlight is off. */
    rings?: number[] | null;
    /** What lies over the page: from `top` down (the phone sheet), from `left` rightwards (the side panel). */
    edges?: () => { top: number; left: number } | undefined;
    /** Changes when the edges may have. */
    edgesMoved?: number;
  };
  let {
    reference,
    user,
    past = [],
    mask,
    selected,
    onselect,
    interactive = true,
    preview = false,
    zoomK = $bindable(1),
    inView = $bindable(0),
    viewport = $bindable({ x0: 0, y0: 0, x1: 1, y1: 1 }),
    zoomed = $bindable(false),
    youLabel,
    describe,
    labels = true,
    goal = null,
    start = null,
    favs = [],
    rings = null,
    edges,
    edgesMoved = 0,
  }: Props = $props();

  const uid = $props.id();
  const STAR =
    'M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z';

  let svg: SVGSVGElement | undefined = $state();
  let cw = $state(0);
  const box = $derived(plotBox(cw || SIZE.w, preview));
  const base = $derived(makeScales(reference, user, box, past));
  const groups = $derived(groupsFor(labels));
  const groupOf = (i: number) =>
    groups.find((g) => inGroup(g, reference.label[i]));

  const zoom = new MapZoom();
  const view = $derived(interactive ? zoom.view : IDENTITY);
  $effect(() => {
    zoomK = view.k;
    zoomed = view.k > 1.01 || view.x !== 0 || view.y !== 0;
  });
  // base-space pixel positions of every speaker
  const bx = $derived(Float64Array.from(reference.f0, (v) => base.x(v)));
  const by = $derived(Float64Array.from(reference.scale, (v) => base.y(v)));
  const ids = $derived(
    Array.from({ length: reference.n }, (_, i) => i).filter((i) => mask[i]),
  );
  const picker = $derived(
    makePicker(
      ids,
      (i) => bx[i],
      (i) => by[i],
    ),
  );
  $effect(() => {
    inView = countInView(ids, bx, by, view, box);
    viewport = viewportOf(view, box);
  });
  // voices in pitch order, for the keyboard walk
  const order = $derived(
    [...ids].sort((a, b) => reference.f0[a] - reference.f0[b]),
  );

  const groupIds = $derived(
    groups.map((g) => ids.filter((i) => inGroup(g, reference.label[i]))),
  );
  // density regions (50% and 90%) of each group, in base px; drawn scaled by the zoom
  const regions = $derived(
    groups.map((g, gi) => ({
      ...g,
      paths: densityRegions(
        groupIds[gi].map((i) => [bx[i], by[i]] as [number, number]),
        box.w,
        box.h,
      ),
    })),
  );
  // of the zoom alone, not of the view: panning must not draw the dots again
  const k = $derived(view.k);
  const look = $derived(dotLook(k));
  const cx = $derived(panCell(view.x));
  const cy = $derived(panCell(view.y));
  const dots = $derived(
    groups.map((g, gi) => ({
      ...g,
      d: dotPath(groupIds[gi], bx, by, g.shape, { k, cx, cy, r: look.r, box }),
    })),
  );

  // axes follow the zoom: the visible domain of the base scales
  const dom = $derived({
    x: base.x.range().map((r) => base.x.invert((r - view.x) / view.k)),
    y: base.y.range().map((r) => base.y.invert((r - view.y) / view.k)),
  });
  const xScale = $derived(base.x.copy().domain(dom.x).range(base.x.range()));
  const yScale = $derived(base.y.copy().domain(dom.y).range(base.y.range()));
  const ranges = $derived(domainText(dom.x, dom.y));

  const you = $derived(
    user ? { x: base.x(user.f0), y: base.y(user.scale) } : null,
  );
  const ell = $derived(
    user ? linePath(youEllipse(user, base.x, base.y)) + 'Z' : '',
  );
  const trail = $derived(
    past.map((p) => ({ ...p, x: base.x(p.f0), y: base.y(p.scale) })),
  );
  const trailLine = $derived(
    trail.length
      ? linePath([...trail, ...(you ? [you] : [])].map((p) => [p.x, p.y]))
      : '',
  );

  $effect(() => {
    if (svg && interactive) return zoom.attach(svg, box.w, box.h);
  });
  const middle = $derived(middleOf(box));
  /** The plot without the part under the side panel. */
  function openBox() {
    const left = edges?.()?.left ?? Infinity;
    const under = svg
      ? Math.max(0, svg.getBoundingClientRect().left + box.w - left)
      : 0;
    return { ...box, w: box.w - under };
  }
  /** Scroll the page if the mark at a base position will not be seen between the header and the phone sheet. */
  function scrollIntoSight(x: number, y: number) {
    const bottom = edges?.()?.top ?? Infinity;
    if (!svg || bottom === Infinity) return;
    const at = svg.getBoundingClientRect().top + toScreen(zoom.target, x, y)[1];
    const top = parseFloat(
      getComputedStyle(svg).getPropertyValue('--topbar-h') || '0',
    );
    const reach = 16; // the ring around the mark
    if (at - reach >= top && at + reach <= bottom) return;
    window.scrollTo({
      top: window.scrollY + at - (top + bottom) / 2,
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }
  export function resetView() {
    zoom.reset();
  }
  export function focus() {
    svg?.focus();
  }
  export function zoomIn() {
    zoom.by(ZOOM_STEP, middle);
  }
  export function zoomOut() {
    zoom.by(1 / ZOOM_STEP, middle);
  }
  /// Zoom to at least 4x and put a reference voice in the middle of the plot.
  export function locate(i: number) {
    if (i < 0 || i >= reference.n) return;
    zoom.centre(bx[i], by[i], middleOf(openBox()));
  }
  export function findMe() {
    if (you) zoom.centre(you.x, you.y, middleOf(openBox()));
  }
  $effect(() => {
    // a new selection (keyboard, chooser, list) is brought into view, clear of the inspector
    void edgesMoved;
    const at =
      selected?.kind === 'you'
        ? you
        : selected && { x: bx[selected.index], y: by[selected.index] };
    if (!at || !svg || !interactive) return;
    const [dx, dy] = revealShift(zoom.target, openBox(), at.x, at.y);
    if (dx || dy) zoom.pan(dx, dy);
    // a frame later: the page is laid out, and the plot has been moved to where it is going
    const frame = requestAnimationFrame(() => scrollIntoSight(at.x, at.y));
    return () => cancelAnimationFrame(frame);
  });

  let hover = $state<Hit | null>(null);
  /** Voices at the spot under the pointer. */
  let hoverN = $state(1);
  let pointer = $state(false);
  let touch = false;
  let choose = $state<{ x: number; y: number; ids: number[] } | null>(null);
  /** The trail point under the pointer or focus (its card shows). */
  let hoverPast = $state<number | null>(null);

  const onTrail = (e: Event) => !!(e.target as Element).closest?.('.pastlink');
  function pickAt(e: MouseEvent, radius: number): Hit | null {
    const r = svg!.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (you && hitsYou(view, you.x, you.y, x, y))
      return { kind: 'you', index: 0 };
    const i = picker.nearest(view, x, y, radius);
    return i === null ? null : { kind: 'ref', index: i };
  }
  function onmove(e: PointerEvent) {
    if (preview || e.pointerType !== 'mouse' || e.buttons || onTrail(e)) return;
    const h = pickAt(e, PICK_MOUSE);
    if (h?.kind === hover?.kind && h?.index === hover?.index) return;
    hover = h;
    hoverN = h?.kind === 'ref' ? picker.here(view, h.index).length : 1;
  }
  function onclick(e: MouseEvent) {
    if (preview || onTrail(e)) return;
    const h = pickAt(e, touch ? PICK_TOUCH : PICK_MOUSE);
    const here = h?.kind === 'ref' ? picker.here(view, h.index) : [];
    if (h && here.length >= 2) {
      const [x, y] = toScreen(view, bx[h.index], by[h.index]);
      choose = { x, y, ids: here };
      onselect(null);
      return;
    }
    choose = null;
    onselect(h);
  }
  function onkeydown(e: KeyboardEvent) {
    if (preview || e.altKey || e.ctrlKey || e.metaKey) return;
    pointer = false;
    if (e.key === 'Enter' && onTrail(e)) return; // opens the session
    const a = mapKey(e, {
      interactive,
      hasUser: !!user,
      voiceSelected: selected?.kind === 'ref',
    });
    if (!a) return;
    if (a.do === 'close') {
      if (choose) choose = null;
      else onselect(null);
    } else if (a.do === 'play') {
      const clip = reference.clip?.[selected!.index];
      if (!clip) return;
      e.preventDefault();
      player.toggle(clip);
    } else if (a.do === 'you') {
      e.preventDefault();
      onselect({ kind: 'you', index: 0 });
    } else if (a.do === 'step') {
      e.preventDefault();
      if (order.length)
        onselect({ kind: 'ref', index: stepVoice(order, selected, a.by) });
    } else if (a.do === 'pan') {
      e.preventDefault();
      zoom.pan(a.dx, a.dy);
    } else if (a.do === 'zoom') zoom.by(a.by, middle);
    else zoom.reset();
  }
  /// Close the chooser, with the focus back on the map.
  function leaveChooser() {
    choose = null;
    svg?.focus();
  }

  const markOf = (h: Hit | null): MarkAt | null => {
    if (!h) return null;
    if (h.kind === 'you') {
      if (!you) return null;
      const [x, y] = toScreen(view, you.x, you.y);
      return { x, y, shape: 'you', color: 'var(--text)' };
    }
    const g = groupOf(h.index);
    const [x, y] = toScreen(view, bx[h.index], by[h.index]);
    return {
      x,
      y,
      shape: g?.shape ?? 'circle',
      color: g?.color ?? 'var(--ref-dot)',
    };
  };
  const sel = $derived(markOf(selected));
  // over the selected mark the ring and the inspector already say everything
  const hov = $derived(
    selected && hover?.kind === selected.kind && hover.index === selected.index
      ? null
      : markOf(hover),
  );
  const tip = $derived.by((): Tip | null => {
    if (!hover) return null;
    if (hover.kind === 'you')
      return user
        ? { kind: 'you', numbers: [user.f0.toFixed(0), fmtRes(user.scale)] }
        : null;
    const i = hover.index;
    if (hoverN >= 2) return { kind: 'spot', count: hoverN };
    const g = groupOf(i);
    const d = reference.dur?.[i] ?? 0;
    return {
      kind: 'voice',
      group: g?.name ?? '',
      shape: g?.shape ?? 'circle',
      color: g?.color ?? 'var(--ref-dot)',
      corpus: reference.corpus?.[i] ?? '',
      numbers: [reference.f0[i].toFixed(0), String(resPct(reference.scale[i]))],
      clip: !reference.clip?.[i]
        ? ''
        : d > 0
          ? `a ${d.toFixed(1)} s clip`
          : 'a clip',
    };
  });

  onMount(() => {
    const kind = (e: PointerEvent) =>
      (touch = e.pointerType === 'touch' || e.pointerType === 'pen');
    svg?.addEventListener('pointerdown', kind, { capture: true });
    return () => {
      svg?.removeEventListener('pointerdown', kind, { capture: true });
      zoom.dispose();
    };
  });
</script>

<div class="plot" class:preview bind:clientWidth={cw} style:height="{box.h}px">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <svg
    bind:this={svg}
    width={box.w}
    height={box.h}
    role={preview ? 'img' : 'application'}
    tabindex={preview ? undefined : 0}
    aria-label={
      preview
        ? 'Pitch and resonance map with your position'
        : `${rings ? 'Voices heard as ambiguous are highlighted. ' : ''}Pitch and resonance map. Shift with the left or right arrow steps through the voices, plus and minus zoom, the arrow keys pan, 0 resets, Home jumps to you, Enter plays the selected voice.`
    }
    data-testid="plot"
    data-k={view.k.toFixed(3)}
    data-domain={ranges}
    class:static={!interactive}
    class:pointer
    onpointerdown={() => (pointer = true)}
    onpointermove={onmove}
    onpointerleave={() => (hover = null)}
    {onclick}
    {onkeydown}
  >
    <defs>
      <clipPath id="clip-{uid}">
        <rect
          x={box.l}
          y={box.t}
          width={Math.max(0, box.w - box.l - box.r)}
          height={Math.max(0, box.h - box.t - box.b)}
        />
      </clipPath>
    </defs>
    <MapAxes
      {box}
      x={xScale}
      y={yScale}
      xTicks={pitchTicks(xScale, box.w, preview)}
      yTicks={resonanceTicks(yScale, box.w, preview)}
      {preview}
    />
    <g clip-path="url(#clip-{uid})">
      <g
        transform="translate({view.x} {view.y}) scale({view.k})"
        opacity={1 - look.full}
        class="regions"
        aria-hidden="true"
      >
        {#each regions as g (g.label)}
          <path
            d={g.paths[1]}
            fill={g.color}
            fill-opacity="0.12"
            stroke={g.color}
            stroke-opacity="0.45"
            fill-rule="evenodd"
          />
          <path
            d={g.paths[0]}
            fill={g.color}
            fill-opacity="0.22"
            stroke={g.color}
            stroke-opacity="0.8"
            fill-rule="evenodd"
          />
        {/each}
      </g>
      {#if goal && (goal.f0 || goal.sc) && !preview}
        {@const gx0 = goal.f0 ? base.x(goal.f0[0]) : box.l}
        {@const gx1 = goal.f0 ? base.x(goal.f0[1]) : box.w - box.r}
        {@const gy0 = goal.sc ? base.y(goal.sc[1]) : box.t}
        {@const gy1 = goal.sc ? base.y(goal.sc[0]) : box.h - box.b}
        <g
          transform="translate({view.x} {view.y}) scale({view.k})"
          aria-hidden="true"
        >
          <rect
            x={gx0}
            y={gy0}
            width={Math.max(1, gx1 - gx0)}
            height={Math.max(1, gy1 - gy0)}
            rx={8 / view.k}
            class="gtarget"
            vector-effect="non-scaling-stroke"
            data-testid="map-target"
          />
        </g>
      {/if}
      {#if you}
        <g
          transform="translate({view.x} {view.y}) scale({view.k})"
          aria-hidden="true"
        >
          <path d={ell} class="region" data-testid="you-region" />
        </g>
      {/if}
      <g
        aria-hidden="true"
        class="dots"
        transform="translate({view.x} {view.y})"
        opacity={0.3 + 0.25 * look.full}
      >
        {#each dots as g (g.label)}
          <!-- circles are zero-length round-capped segments (short path text); triangles are filled -->
          {#if g.shape === 'circle'}
            <path
              d={g.d}
              fill="none"
              stroke={g.color}
              stroke-width={2 * look.r}
              stroke-linecap="round"
            />
          {:else}
            <path d={g.d} fill={g.color} stroke={g.color} stroke-width="0.6" />
          {/if}
        {/each}
      </g>
      {#if rings && !preview}
        <g aria-hidden="true" data-testid="map-between">
          {#each rings as ri (ri)}
            {@const [rx, ry] = toScreen(view, bx[ri], by[ri])}
            <circle cx={rx} cy={ry} r={box.w < 480 ? 4 : 5} class="between" />
          {/each}
        </g>
      {/if}
      {#if !preview}
        <!-- over the dots and your range, under you, your sessions and the selected voice -->
        <text x={box.l + 6} y={box.t + 14} class="dir halo">↑ brighter</text>
        <text x={box.l + 6} y={box.h - box.b - 8} class="dir halo"
          >↓ darker</text
        >
      {/if}
      {#if trail.length}
        <MapTrail
          points={trail}
          line={trailLine}
          {view}
          {preview}
          bind:hover={hoverPast}
          onenter={() => (hover = null)}
        />
      {/if}
      {#if start &&
      !preview &&
      Number.isFinite(start.f0) &&
      Number.isFinite(start.scale)}
        {@const [sx, sy] = toScreen(view, base.x(start.f0), base.y(start.scale))}
        <g aria-hidden="true" data-testid="map-start">
          <path d="M{sx} {sy - 7}l7 7l-7 7l-7 -7z" class="startmark" />
          <text x={sx - 18} y={sy + 4} text-anchor="end" class="startlab"
            >Start</text
          >
        </g>
      {/if}
      {#if you}
        {@const [x, y] = toScreen(view, you.x, you.y)}
        <MapYou {x} {y} {preview} label={youLabel} />
      {/if}
      {#if hov && !preview}
        <MapMark at={hov} r={look.r * 1.6} />
      {/if}
      {#if sel}
        <MapMark
          at={sel}
          r={look.r * 1.6}
          selected
          data-testid="selected-mark"
        />
      {/if}
      <!-- favourites are drawn last, so a selected voice or you never hides a star -->
      {#each favs as fi (fi)}
        {@const [fx, fy] = toScreen(view, bx[fi], by[fi])}
        <g
          transform="translate({fx - 8} {fy - 8}) scale(.6667)"
          aria-hidden="true"
          data-testid="map-fav"
        >
          <path d={STAR} class="favstar" />
        </g>
      {/each}
    </g>
  </svg>

  {#if hov && tip}
    <MapTip
      {tip}
      place={
        tip.kind === 'you'
          ? { x: hov.x, y: hov.y, tx: '22px', ty: '-28px' }
          : tipPlace(hov.x, hov.y, box, {
              width: 270,
              gap: 22,
              low: 0.78,
              up: 24,
              down: 28,
            })
      }
      data-testid={tip.kind === 'you' ? undefined : 'hovercard'}
    />
  {/if}

  {#if hoverPast !== null && trail[hoverPast]?.id}
    {@const p = trail[hoverPast]}
    {@const [x, y] = toScreen(view, p.x, p.y)}
    <MapTip
      tip={{
        kind: 'past',
        day: p.date ? trailDay(p.date) : '',
        numbers: [p.f0.toFixed(0), fmtRes(p.scale)],
      }}
      place={
        tipPlace(x, y, box, {
          width: 240,
          gap: 24,
          low: 0.7,
          up: 20,
          down: 20,
        })
      }
      data-testid="pastcard"
    />
  {/if}

  {#if choose}
    <MapChooser
      spot={choose}
      {box}
      voices={choose.ids.map((i) => ({
        i,
        shape: groupOf(i)?.shape ?? 'circle',
        color: groupOf(i)?.color ?? 'var(--ref-dot)',
        text: `${reference.f0[i].toFixed(0)} Hz, resonance ${fmtRes(reference.scale[i])}`,
        about: describe(i),
      }))}
      onpick={(i) => {
        onselect({ kind: 'ref', index: i });
        leaveChooser();
      }}
      onclose={leaveChooser}
    />
  {/if}

  {#if !preview}
    <span class="sr-only" data-testid="domain">Showing {ranges}</span>
  {/if}
</div>

<style>
  .between {
    fill: var(--surface);
    stroke: var(--text);
    stroke-width: 2;
  }
  .plot {
    position: relative;
    width: 100%;
    min-width: 0;
  }
  svg[data-testid="plot"] {
    display: block;
    background: transparent;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    cursor: grab;
  }
  svg.static,
  .preview svg {
    touch-action: pan-y pinch-zoom;
    cursor: pointer;
  }
  svg:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
  /* a pointer press focuses the map without a ring (a keyboard press brings it back) */
  svg.pointer,
  svg.pointer:focus,
  svg.pointer:focus-visible {
    outline: none;
  }
  .regions path {
    vector-effect: non-scaling-stroke;
    stroke-width: 1.2;
  }
  /* your 95% range: a soft teal band with a dashed outline, under the dots */
  .region {
    fill: var(--accent);
    fill-opacity: 0.1;
    stroke: var(--text);
    stroke-dasharray: 4 3;
    stroke-width: 1.25;
    vector-effect: non-scaling-stroke;
  }
  .gtarget {
    fill: var(--accent-soft);
    fill-opacity: 0.55;
    stroke: var(--accent-data);
    stroke-width: 2;
    stroke-dasharray: 6 4;
  }
  .startmark {
    fill: var(--surface);
    stroke: var(--you);
    stroke-width: 2;
  }
  .startlab {
    font-size: 12px;
    font-weight: var(--fw-semibold);
    fill: var(--text);
    paint-order: stroke;
    stroke: var(--surface);
    stroke-width: 4px;
    stroke-linejoin: round;
  }
  .favstar {
    fill: var(--accent-data);
    stroke: var(--surface);
    stroke-width: 2.5;
  }
  .dir {
    fill: var(--text);
    font-size: 13px;
    font-weight: var(--fw-semibold);
  }
  .halo {
    paint-order: stroke;
    stroke: var(--surface);
    stroke-width: 4px;
    stroke-linejoin: round;
  }
</style>
