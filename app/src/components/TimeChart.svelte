<script lang="ts">
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Axis from '../design/Axis.svelte';
  import Mark from '../design/Mark.svelte';
  import Plot from '../design/Plot.svelte';
  import Range from '../design/Range.svelte';
  import TargetBand from '../design/TargetBand.svelte';
  import Tip from '../design/Tip.svelte';
  import Trend from '../design/Trend.svelte';
  import { dateText } from '../lib/dates';
  import { resPct, fmtRes } from '../lib/resonance';
  import type { Component } from 'svelte';
  import { Tween } from 'svelte/motion';
  import { cubicOut } from 'svelte/easing';
  import { tweenMs } from '../lib/motion';
  import { REASON_TEXT } from '../lib/quality';
  import type { Spread } from '../lib/bands';
  import {
    leftOut,
    timeAxis,
    xScale,
    yScale,
    type Band,
    type Kind,
    type Pt,
  } from '../lib/progress';

  // One time chart card of the Progress page (design v3, mockups/progress.html). Two are stacked and share the date axis
  // (the same `domain`, the same margins) and the hovered or focused session: a guide line and a ring on both, one card
  // with both values on the chart being used. Each session is a dot with a vertical capsule for its 95% range; the start
  // is a dashed line, the target a tinted band with dotted edges. The right margin names
  // Start and Target and shows the typical female
  // (circle) and male (triangle) range of the reference voices. Hover, tap, focus and the arrow keys select a session;
  // a click, a second tap or Enter opens it.
  let {
    kind,
    title,
    icon: Icon,
    sub,
    unit,
    digits,
    pts,
    domain,
    baseline,
    target,
    female = null,
    male = null,
    other = new Set<string>(),
    faint = [],
    selected = $bindable(null),
    origin = $bindable(null),
    tipOf,
    onopen,
  }: {
    kind: Kind;
    title: string;
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    sub: string;
    unit: string;
    digits: number;
    pts: Pt[];
    domain: [number, number];
    baseline: number | null;
    target: Band | null;
    female?: Spread | null;
    male?: Spread | null;
    /** Sessions recorded on another microphone or setup than the latest: drawn hollow and dashed. */
    other?: Set<string>;
    /** Sessions of another text: faint dashed squares, never joined and not opened (not compared with these). */
    faint?: Pt[];
    selected: string | null;
    /** Which chart the user is working in: only that one shows the card (both show the guide line). */
    origin: Kind | null;
    /** The card of a session: its line of text, and both values. */
    tipOf: (
      id: string,
    ) => {
      when: string;
      items: { label: string; value: string; range: string }[];
    } | null;
    onopen: (id: string) => void;
  } = $props();

  let w = $state(320);
  const phone = $derived(w < 500);
  // The margins hold words, so they grow with the text size. When that would leave no room for the plot, the words in
  // the right margin go (the legend under the charts names both lines).
  const zoom = $derived(
    w && typeof document !== 'undefined'
      ? parseFloat(getComputedStyle(document.documentElement).fontSize) / 16
      : 1,
  );
  const ML = $derived((phone ? 40 : 52) * zoom);
  const tight = $derived(zoom > 1 && w - ML - (phone ? 82 : 86) * zoom < 100);
  const MR = $derived(tight ? 30 : (phone ? 82 : 86) * zoom);
  const MT = 14;
  const MB = $derived(30 * zoom);
  const H = $derived((w < 640 ? 200 : 230) + MB - 30);
  const PH = $derived(H - MT - MB);
  const pw = $derived(Math.max(tight ? 40 : 100, w - ML - MR));
  const x = $derived(xScale(domain, 0, pw));
  const y = $derived(
    yScale(
      kind,
      pts,
      [
        ...(baseline ? [baseline] : []),
        ...(target ?? []),
        ...faint.map((p) => p.v),
      ],
      PH,
    ),
  );
  const f = (v: number) =>
    kind === 'scale' ? String(resPct(v)) : v.toFixed(digits);
  const ys = (v: number) => y.scale(v);
  const clamp = (v: number) => Math.max(0, Math.min(PH, v));

  // The target band eases to its new edges when you change it.
  const tlo = new Tween(NaN, { easing: cubicOut });
  const thi = new Tween(NaN, { easing: cubicOut });
  $effect(() => {
    const t = target;
    if (!t) return;
    const first = !Number.isFinite(tlo.current);
    const d = first ? 0 : tweenMs(450);
    void tlo.set(t[0], { duration: d });
    void thi.set(t[1], { duration: d });
  });
  const tband = $derived(
    target && Number.isFinite(tlo.current)
      ? { lo: tlo.current, hi: thi.current }
      : target
        ? { lo: target[0], hi: target[1] }
        : null,
  );
  const bandTop = $derived(tband ? clamp(ys(tband.hi)) : 0);
  const bandBot = $derived(tband ? clamp(ys(tband.lo)) : 0);

  // Labels in the right margin: the Target label moves off the Start label when the two would touch.
  const startY = $derived(baseline ? ys(baseline) : 0);
  const LAB_GAP = 20;
  const labInside = (v: number) => Math.min(PH - 6, Math.max(6, v));
  const targetLabY = $derived.by(() => {
    if (!tband) return 0;
    const mid = labInside((bandTop + bandBot) / 2);
    if (!baseline) return mid;
    const s = labInside(startY);
    if (Math.abs(mid - s) >= LAB_GAP) return mid;
    // too close: the Target label steps away from Start, to the other side when there is no room
    const away = mid <= s ? s - LAB_GAP : s + LAB_GAP;
    return away < 6 || away > PH - 6
      ? mid <= s
        ? s + LAB_GAP
        : s - LAB_GAP
      : away;
  });
  const startLabY = $derived(labInside(startY));
  const mx = $derived(pw + 14);
  // a point a recording problem leaves out (`Pt.why`) is hollow, labelled with the reason, and not on the line
  const line = $derived(
    pts
      .filter((p) => !p.why)
      .map((p, i) => `${i ? 'L' : 'M'}${x(p.t)} ${ys(p.v)}`)
      .join(' '),
  );
  const axis = $derived(timeAxis(domain, pw));
  const sel = $derived(pts.find((p) => p.id === selected) ?? null);
  const left = $derived(leftOut(pts, selected));
  const tipOn = $derived(sel !== null && origin === kind);
  const card = $derived(sel ? tipOf(sel.id) : null);
  const dateStr = (t: number) => dateText(t, { year: 'always' });
  const rangeStr = (p: Pt) =>
    p.lo !== null && p.hi !== null
      ? ` (95% range ${f(p.lo)} to ${f(p.hi)})`
      : '';
  const summary = (p: Pt) =>
    `${dateStr(p.t)}: ${title.toLowerCase()} ${f(p.v)}${unit ? ` ${unit}` : ''}${rangeStr(p)}${p.why ? `. Not compared: ${REASON_TEXT[p.why]}` : ''}.`;

  let pointer = $state<'mouse' | 'touch'>('mouse');
  function nearest(clientX: number, el: Element): Pt | null {
    const r = el.getBoundingClientRect();
    const px = clientX - r.left - ML;
    let best: Pt | null = null;
    let bd = Infinity;
    for (const p of pts) {
      const d = Math.abs(x(p.t) - px);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }
  function onmove(e: PointerEvent) {
    pointer = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    if (pointer === 'mouse') {
      selected = nearest(e.clientX, e.currentTarget as Element)?.id ?? null;
      origin = kind;
    }
  }
  function ondown(e: PointerEvent) {
    pointer = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    const p = nearest(e.clientX, e.currentTarget as Element);
    // a second tap on the session that is already selected opens it
    if (pointer === 'touch' && p && p.id === selected && origin === kind)
      onopen(p.id);
    selected = p?.id ?? null;
    origin = kind;
  }
  function onclick() {
    if (pointer === 'mouse' && sel) onopen(sel.id);
  }
  function onleave() {
    if (pointer === 'mouse') selected = null;
  }
  function onfocus(e: FocusEvent) {
    // a keyboard focus shows the crosshair and card straight away: the selected session if there is one, else the latest
    if (pts.length && (e.currentTarget as Element).matches(':focus-visible')) {
      if (!selected || !pts.some((p) => p.id === selected))
        selected = pts[pts.length - 1].id;
      origin = kind;
    }
  }
  function onkey(e: KeyboardEvent) {
    const i = sel ? pts.indexOf(sel) : -1;
    let j: number | null = null;
    if (e.key === 'ArrowRight') j = Math.min(pts.length - 1, i + 1);
    else if (e.key === 'ArrowLeft')
      j = Math.max(0, i < 0 ? pts.length - 1 : i - 1);
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = pts.length - 1;
    else if (e.key === 'Enter' && sel) {
      e.preventDefault();
      onopen(sel.id);
      return;
    } else if (e.key === 'Escape') {
      selected = null;
      return;
    }
    if (j === null) return;
    e.preventDefault();
    selected = pts[j]?.id ?? null;
    origin = kind;
  }
  const label = $derived(
    `${title} over time, ${pts.length} sessions. Left and right arrow keys move between sessions; Enter opens the selected one.${sel ? ` ${summary(sel)}` : ''}${left.said}`,
  );
  // The card sits left of the hovered point (right of it near the left edge), under the dot, never over it.
  const tipX = $derived(sel ? ML + x(sel.t) : 0);
  const tipY = $derived(sel ? MT + ys(sel.v) : 0);
  let tipW = $state(240);
  const tipLeft = $derived(tipX > w / 2);
  // left edge of the card: beside the point, kept inside the chart's width
  const tipPos = $derived(
    Math.max(0, Math.min(w - tipW, tipLeft ? tipX - 14 - tipW : tipX + 14)),
  );
  const tipAbove = $derived(tipY + 18 + 120 > H + 40);
</script>

<Card
  as="section"
  pad="line"
  aria-labelledby="ch-{kind}"
  data-testid="chart-{kind}"
>
  <CardHead icon={Icon} iconSize={16} {title} id="ch-{kind}" gap={1}>
    <span class="xs muted">{sub}</span>
  </CardHead>
  <Plot
    link={!!sel}
    aria-label={label}
    onkeydown={onkey}
    {onfocus}
    bind:width={w}
  >
    <svg
      width={w}
      height={H}
      role="presentation"
      onpointermove={onmove}
      onpointerdown={ondown}
      onpointerleave={onleave}
      {onclick}
    >
      <g transform="translate({ML} {MT})">
        {#each y.ticks as t (t)}
          <Axis part="rule" x1="0" x2={pw} y1={ys(t)} y2={ys(t)} />
          <Axis part="tick" x="-8" y={ys(t)} text-anchor="end" dy="0.32em"
            >{kind === 'scale' ? resPct(t) : t}</Axis
          >
        {/each}
        {#each axis as a (a.t)}
          {#if a.line}
            <Axis part="rule" x1={x(a.t)} x2={x(a.t)} y1="0" y2={PH} />
          {/if}
          <Axis part="tick" x={x(a.t) + 4} y={PH + 20 * zoom}>{a.label}</Axis>
        {/each}
        {#if tband}
          <TargetBand
            look="over-time"
            x={0}
            y={bandTop}
            width={pw}
            height={bandBot - bandTop}
            data-testid="target-{kind}"
          />
        {/if}
        {#if baseline}
          <Mark kind="start-line" x={0} y={startY} width={pw} />
        {/if}
        <!-- the groups' marks head their ranges, clear of the dates under the plot -->
        {#each [{ g: female, off: 0, c: 'female' }, { g: male, off: 12, c: 'male' }] as const as r (r.c)}
          {#if r.g}
            <Range
              kind="spread"
              group={r.c}
              x={mx + r.off}
              usual={[ys(r.g.p95), ys(r.g.p05)]}
              middle={[ys(r.g.p75), ys(r.g.p25)]}
              height={PH}
            />
            <Mark
              kind={r.c}
              x={mx + r.off}
              y={-7}
              data-testid="group-{r.c}-{kind}"
            />
          {/if}
        {/each}
        {#if baseline && !tight}
          <Axis
            part="name"
            x={mx + 24}
            y={startLabY}
            dy="0.32em"
            data-testid="lab-start-{kind}"
            >Start</Axis
          >
        {/if}
        {#if tband && !tight}
          <Axis
            part="name"
            aim
            x={mx + 24}
            y={targetLabY}
            dy="0.32em"
            data-testid="lab-target-{kind}"
            >Target</Axis
          >
        {/if}
        {#if sel}
          <Trend part="guide" x1={x(sel.t)} x2={x(sel.t)} y1="0" y2={PH} />
        {/if}
        {#each faint as p (p.id)}
          <Mark
            kind="not-compared"
            x={x(p.t)}
            y={clamp(ys(p.v))}
            aria-hidden="true"
            data-testid="faint-{kind}"
          />
        {/each}
        <Trend part="line" d={line} />
        {#each pts as p, i (p.id)}
          <Trend part="point" order={Math.min(i, 12)} data-testid="pt-{kind}">
            {#if p.lo !== null && p.hi !== null}
              <Range
                kind="session"
                x={x(p.t)}
                top={ys(p.hi)}
                bottom={ys(p.lo)}
                height={PH}
              />
            {/if}
            {#if p.id === selected}
              <Mark kind="picked" x={x(p.t)} y={ys(p.v)} />
            {/if}
            <Mark
              kind="session"
              x={x(p.t)}
              y={ys(p.v)}
              r={i === pts.length - 1 ? 7 : 5.5}
              hollow={other.has(p.id) || !!p.why}
              data-testid={p.why ? `hollow-${kind}` : undefined}
            />
            {#if p.why && p === left.written}
              <Axis
                part="tick"
                x={Math.min(x(p.t), pw - 4)}
                y={ys(p.v) < 22 ? ys(p.v) + 24 : ys(p.v) - 14}
                text-anchor={x(p.t) > pw - 40 ? 'end' : 'middle'}
                aria-hidden="true"
                data-testid="hollow-label-{kind}"
                >{REASON_TEXT[p.why]}</Axis
              >
            {/if}
          </Trend>
        {/each}
      </g>
    </svg>
    {#if pts.length === 0}
      <p class="none muted small">No sessions in this period.</p>
    {/if}
    {#if sel && tipOn && card}
      <Tip
        x={tipPos}
        y={tipY + (tipAbove ? -18 : 18)}
        above={tipAbove}
        bind:width={tipW}
        open={pointer === 'touch' ? 'tap again' : 'click or Enter'}
        role="status"
        data-testid="tip-{kind}"
      >
        <div class="xs muted">{card.when}</div>
        <div class="vals">
          {#each card.items as it (it.label)}
            <div>
              <div class="xs muted">{it.label}</div>
              <b class="num">{it.value}</b>
              {#if it.range}
                <span class="xs muted num">{it.range}</span>
              {/if}
            </div>
          {/each}
        </div>
      </Tip>
    {/if}
  </Plot>
</Card>

<style>
  .none {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
  }
  .vals {
    display: flex;
    gap: var(--sp-4);
  }
</style>
