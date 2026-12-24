<script lang="ts">
  // The Live pitch trace (design: docs/design/mockups/live.html): three faint preset bands, the chosen target on top of
  // them (a solid band with dashed edges, or a start line with the target side shaded), a smoothed line that is dotted
  // while the reading is uncertain, and one overlay for no voice or noise that never changes the layout.
  import type { Frame } from '../lib/livepitch';
  import {
    PITCH_PRESETS,
    PRESET_IDS,
    PRESET_SHORT,
    PRESET_TICKS,
    toneHz,
    type PitchTarget,
  } from '../lib/livetarget';
  import { bandFill, bandStroke } from '../lib/livebands';
  import LiveBandDefs from './LiveBandDefs.svelte';
  import { runs, smoothPath, tracePoints } from '../lib/livetrace';

  let {
    frames,
    from,
    target,
    axis,
    guide = null,
    gap = null,
    current = false,
    crowded = false,
    prompt = true,
    label,
  }: {
    frames: Frame[];
    from: number;
    target: PitchTarget;
    /** Lowest and highest pitch on the axis (Hz), fixed by the screen before listening starts. */
    axis: [number, number];
    guide?: 'glide' | 'hold' | null;
    gap?: 'silent' | 'noise' | null;
    current?: boolean;
    /** The resonance dots are under it: a low window gets a shorter chart, so the card stays clear of the dock. */
    crowded?: boolean;
    /** Ask to speak while there is no reading. */
    prompt?: boolean;
    label: string;
  } = $props();

  let W = $state(340);
  const compact = $derived(W < 500);
  let windowH = $state(900);
  const H = $derived(
    crowded && windowH < 700
      ? 190
      : compact || (crowded && windowH < 840)
        ? 240
        : 280,
  );
  const P = { l: 34, r: 10, t: 10, b: 24 };
  const dom = $derived(axis);
  const lg = Math.log;
  const x = (t: number) => P.l + (t / 10) * (W - P.l - P.r);
  const y = (f: number) => {
    const c = Math.max(dom[0], Math.min(dom[1], f));
    return (
      H -
      P.b -
      ((lg(c) - lg(dom[0])) / (lg(dom[1]) - lg(dom[0]))) * (H - P.b - P.t)
    );
  };
  const w = $derived(W - P.l - P.r);
  const points = $derived(tracePoints(frames, from));
  const parts = $derived(runs(points));
  const last = $derived(points[points.length - 1]);
  const selected = $derived(target.kind === 'band' ? target.preset : null);
  const mid = $derived(toneHz(target));
  const guideY = $derived(
    guide === 'glide' ? [y(mid / 1.3), y(mid * 1.12)] : [y(mid), y(mid)],
  );
  const pathOf = (i: number) => {
    const r = parts[i];
    const q = r.pts.map((p): [number, number] => [x(p.t), y(p.f)]);
    if (r.u) {
      const before = parts[i - 1]?.pts.at(-1);
      const after = parts[i + 1]?.pts[0];
      if (before) q.unshift([x(before.t), y(before.f)]);
      if (after) q.push([x(after.t), y(after.f)]);
    }
    return smoothPath(q);
  };
  const gapFrom = $derived(last ? x(last.t) : P.l);
  const ticks = $derived(
    PRESET_TICKS.filter((v) => v >= dom[0] && v <= dom[1]),
  );
  const clamped = $derived(
    points
      .flatMap((p, i) =>
        p.f > dom[1] || p.f < dom[0]
          ? [
              {
                t: p.t,
                up: p.f > dom[1],
                show: i % 4 === 0 || i === points.length - 1,
              },
            ]
          : [],
      )
      .filter((c) => c.show),
  );
  const startLabelY = (ys: number, above: boolean) =>
    Math.max(P.t + 12, Math.min(H - P.b - 6, ys + (above ? -6 : 16)));
  // baselines of the band names, which sit at the right edge
  const nameYs = $derived(
    PRESET_IDS.map((k) => PITCH_PRESETS[k])
      .filter(([lo, hi]) => hi > dom[0] && lo < dom[1])
      .map(([lo, hi]) => (y(hi) + y(lo)) / 2 + 4),
  );
  const namesX = $derived(W - P.r - 8 - 40);
  let emptyText = $state<SVGTextElement>();
  let emptyW = $state(0);
  $effect(() => {
    emptyW = emptyText?.getComputedTextLength?.() ?? 0;
  });
  const emptyY = $derived.by(() => {
    const start =
      target.kind === 'above' || target.kind === 'below'
        ? startLabelY(y(target.start), target.kind === 'above')
        : null;
    const clearOfStart = (c: number) =>
      start === null || Math.abs(c - start) >= 22;
    if (P.l + 8 + emptyW <= namesX)
      return [0, -34, 34].map((d) => H / 2 + d).find(clearOfStart) ?? H / 2;
    // the message reaches the band names: take the nearest place clear of them and of the dashed target lines
    const edges =
      target.kind === 'band'
        ? [y(target.lo), y(target.hi)]
        : target.kind === 'none'
          ? []
          : [y(target.start)];
    const places = Array.from(
      { length: 40 },
      (_, i) => H / 2 + (i % 2 ? -(i + 1) : i),
    );
    return (
      places.find(
        (c) =>
          clearOfStart(c) &&
          nameYs.every((n) => Math.abs(c - n) >= 18) &&
          edges.every((e) => e < c - 14 || e > c + 5),
      ) ?? H / 2
    );
  });
  const pillW = $derived(gap === 'noise' ? 60 : 80);
  // the pill ends left of a band name that reaches up to it
  const pillEnd = $derived(
    nameYs.some((n) => n - 12 < P.t + 34) ? namesX - 4 : W - P.r - 4,
  );
  const pillX = $derived(
    Math.max(
      P.l,
      Math.min((gapFrom + W - P.r) / 2 - pillW / 2, pillEnd - pillW),
    ),
  );
</script>

<svelte:window bind:innerHeight={windowH} />

<div class="trace" data-testid="live-trace" bind:clientWidth={W}>
  <svg viewBox="0 0 {W} {H}" role="img" aria-label={label}>
    <LiveBandDefs prefix="lt" />
    {#each PRESET_IDS as k (k)}
      {@const [lo, hi] = PITCH_PRESETS[k]}
      {@const yt = y(hi)}
      {@const yb = y(lo)}
      {@const sel = selected === k}
      <rect
        data-band={k}
        data-sel={sel ? 1 : 0}
        x={P.l}
        y={yt}
        width={w}
        height={yb - yt}
        fill={bandFill(k, sel, 'lt')}
        fill-opacity={sel ? 1 : 0.8}
      />
      {#if sel}
        {#each [yt, yb] as ly (ly)}
          <line
            x1={P.l}
            x2={W - P.r}
            y1={ly}
            y2={ly}
            stroke={bandStroke(k)}
            stroke-width="2"
            stroke-dasharray="6 4"
          />
        {/each}
      {/if}
    {/each}
    {#if target.kind === 'above' || target.kind === 'below'}
      {@const ys = y(target.start)}
      {@const a = target.kind === 'above' ? P.t : ys}
      {@const b = target.kind === 'above' ? ys : H - P.b}
      <rect
        x={P.l}
        y={a}
        width={w}
        height={b - a}
        fill="var(--accent-soft)"
        fill-opacity=".55"
      />
      <line
        x1={P.l}
        x2={W - P.r}
        y1={ys}
        y2={ys}
        stroke="var(--accent-data)"
        stroke-width="2"
        stroke-dasharray="6 4"
      />
    {:else if target.kind === 'band' && !target.preset}
      <rect
        x={P.l}
        y={y(target.hi)}
        width={w}
        height={y(target.lo) - y(target.hi)}
        fill="var(--accent-soft)"
        fill-opacity=".6"
        stroke="var(--accent-data)"
        stroke-width="2"
        stroke-dasharray="6 4"
      />
    {/if}
    {#each ticks as v (v)}
      <text x={P.l - 6} y={y(v) + 4} text-anchor="end">{v}</text>
    {/each}
    <text x={P.l} y={H - 6}>10 s ago</text>
    <text x={W - P.r} y={H - 6} text-anchor="end">now</text>
    <line
      x1={P.l}
      x2={W - P.r}
      y1={H - P.b}
      y2={H - P.b}
      stroke="var(--axis)"
    />
    {#if guide}
      <line
        data-guide={guide}
        x1={x(3)}
        x2={x(8.3)}
        y1={guideY[0]}
        y2={guideY[1]}
        stroke="var(--text)"
        stroke-width="2.5"
        stroke-dasharray="2 7"
        stroke-linecap="round"
      />
      <text x={x(3)} y={guideY[0] + (guide === 'glide' ? 18 : -8)} class="bl"
        >{guide === 'glide' ? 'Glide up' : 'Hold'}</text
      >
    {/if}
    {#each parts as r, i (i)}
      {@const d = pathOf(i)}
      {#if d}
        <path
          {d}
          fill="none"
          stroke="var(--surface)"
          stroke-opacity=".85"
          stroke-width="7"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <path
          data-run={r.u ? 'unsure' : 'ok'}
          {d}
          fill="none"
          stroke="var(--accent-data)"
          stroke-width={r.u ? 3 : 3.5}
          stroke-dasharray={r.u ? '0.1 7' : undefined}
          stroke-linejoin="round"
          stroke-linecap="round"
        />
      {/if}
    {/each}
    {#if gap}
      <rect
        x={gapFrom}
        y={P.t}
        width={Math.max(0, W - P.r - gapFrom)}
        height={H - P.b - P.t}
        fill="url(#lt-n)"
        fill-opacity={gap === 'noise' ? 1 : 0.5}
        data-testid="live-gap"
      />
      <rect
        x={pillX}
        y={P.t + 6}
        width={pillW}
        height="28"
        rx="14"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        data-testid="live-gap-pill"
      />
      <text
        x={pillX + pillW / 2}
        y={P.t + 25}
        text-anchor="middle"
        class="gaplbl"
        data-testid="live-gap-label"
        >{gap === 'noise' ? 'Noise' : 'No voice'}</text
      >
    {:else if !points.length && prompt}
      <text bind:this={emptyText} x={P.l + 8} y={emptyY} class="empty"
        >Speak and your pitch appears</text
      >
    {/if}
    {#each clamped as c (c.t)}
      <path
        data-testid="live-clamp"
        d={
          c.up
            ? `M ${x(c.t) - 6} ${P.t + 8} L ${x(c.t)} ${P.t + 2} L ${x(c.t) + 6} ${P.t + 8}`
            : `M ${x(c.t) - 6} ${H - P.b - 8} L ${x(c.t)} ${H - P.b - 2} L ${x(c.t) + 6} ${H - P.b - 8}`
        }
        fill="none"
        stroke="var(--accent-data)"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    {/each}
    {#if target.kind === 'above' || target.kind === 'below'}
      <!-- over the line, with a halo, so the line never crosses it -->
      <text
        x={P.l + 6}
        y={startLabelY(y(target.start), target.kind === 'above')}
        class="bl h"
        data-testid="start-label"
        >Start {target.start}</text
      >
    {/if}
    {#if last && !gap && current}
      <circle cx={x(last.t)} cy={y(last.f)} r="11" fill="var(--you-halo)" />
      <circle
        cx={x(last.t)}
        cy={y(last.f)}
        r="6"
        fill="var(--accent-data)"
        stroke="var(--surface)"
        stroke-width="2.5"
      />
    {/if}
    <!-- last, with a halo: neither the line nor the marker covers a name -->
    {#each PRESET_IDS as k (k)}
      {@const [lo, hi] = PITCH_PRESETS[k]}
      {#if hi > dom[0] && lo < dom[1]}
        <text
          x={W - P.r - 8}
          y={(y(hi) + y(lo)) / 2 + 4}
          text-anchor="end"
          class="bl h"
          >{PRESET_SHORT[k]}</text
        >
      {/if}
    {/each}
  </svg>
</div>

<style>
  .trace svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
  text {
    font-family: var(--font-sans);
    font-size: 12px;
    fill: var(--text-muted);
  }
  text.bl {
    font-weight: var(--fw-semibold);
    fill: var(--text);
  }
  text.h {
    paint-order: stroke;
    stroke: var(--surface);
    stroke-width: 3px;
    stroke-linejoin: round;
  }
  text.gaplbl {
    fill: var(--text);
    font-weight: var(--fw-semibold);
  }
  text.empty {
    fill: var(--text);
    font-size: 14px;
  }
</style>
