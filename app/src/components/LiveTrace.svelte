<script lang="ts">
  // The Live pitch trace (design: docs/design/mockups/live.html): three faint preset bands, the chosen target on top of
  // them (a solid band with dashed edges, or a start line with the target side shaded), a smoothed line that is dotted
  // while the reading is uncertain, and one overlay for no voice or noise that never changes the layout.
  import type { Frame } from '../lib/livepitch';
  import { placeHint, type Box, type Placed } from '../lib/livehint';
  import {
    PITCH_PRESETS,
    PRESET_IDS,
    PRESET_SHORT,
    PRESET_TICKS,
    toneHz,
    type PitchTarget,
  } from '../lib/livetarget';
  import Axis from '../design/Axis.svelte';
  import BandDefs from '../design/BandDefs.svelte';
  import TargetBand from '../design/TargetBand.svelte';
  import Trace from '../design/Trace.svelte';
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
    /** Ask to speak while there is no reading; a guide says what to do instead. */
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
  const HINT = 'Speak and your pitch appears'.split(' ');
  const hinting = $derived(prompt && !guide && !gap && !points.length);
  let hint = $state<SVGGElement>();
  // one line at mid height until the drawing can be measured; null where no place is free
  let placed = $state<Placed | null | undefined>();
  $effect(() => {
    const text = hint?.querySelector('text');
    // a drawing that cannot be measured (no layout) keeps the one line
    if (!text?.getBBox) return;
    const area = { l: P.l + 8, t: P.t + 2, r: W - P.r - 4, b: H - P.b - 2 };
    const edges = (
      target.kind === 'band'
        ? [target.lo, target.hi]
        : target.kind === 'none'
          ? []
          : [target.start]
    ).map((f): Box => ({ l: P.l, t: y(f) - 3, r: W - P.r, b: y(f) + 3 }));
    // the other labels move with these: measure once they are drawn
    void [nameYs, ticks];
    const frame = requestAnimationFrame(() => {
      const { widthOf, fontSize, labels } = measured(text);
      placed = placeHint(HINT, widthOf, fontSize, area, [...labels, ...edges]);
    });
    return () => cancelAnimationFrame(frame);
  });
  /** The hint's widths and letter size, and the boxes of the other labels, a halo wide. */
  function measured(text: SVGTextElement) {
    const style = getComputedStyle(text);
    const pen = document.createElement('canvas').getContext('2d')!;
    pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    if (style.letterSpacing !== 'normal')
      pen.letterSpacing = style.letterSpacing;
    const widthOf = (from: number, to: number) =>
      pen.measureText(HINT.slice(from, to).join(' ')).width;
    const labels = [...text.ownerSVGElement!.querySelectorAll('text')]
      .filter((t) => !hint!.contains(t))
      .map((t): Box => {
        const b = t.getBBox();
        return {
          l: b.x - 3,
          t: b.y - 2,
          r: b.x + b.width + 3,
          b: b.y + b.height + 2,
        };
      });
    return { widthOf, fontSize: parseFloat(style.fontSize), labels };
  }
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
    <BandDefs prefix="lt" />
    {#each PRESET_IDS as k (k)}
      {@const [lo, hi] = PITCH_PRESETS[k]}
      {@const sel = selected === k}
      <TargetBand
        look="trace-preset"
        preset={k}
        chosen={sel}
        prefix="lt"
        data-band={k}
        data-sel={sel ? 1 : 0}
        x={P.l}
        y={y(hi)}
        width={w}
        height={y(lo) - y(hi)}
      />
    {/each}
    {#if target.kind === 'above' || target.kind === 'below'}
      {@const ys = y(target.start)}
      {@const a = target.kind === 'above' ? P.t : ys}
      {@const b = target.kind === 'above' ? ys : H - P.b}
      <TargetBand look="trace-side" x={P.l} y={a} width={w} height={b - a} />
      <TargetBand look="start" x={P.l} y={ys} width={w} />
    {:else if target.kind === 'band' && !target.preset}
      <TargetBand
        look="trace"
        x={P.l}
        y={y(target.hi)}
        width={w}
        height={y(target.lo) - y(target.hi)}
      />
    {/if}
    {#each ticks as v (v)}
      <Axis part="tick" fixed x={P.l - 6} y={y(v) + 4} text-anchor="end"
        >{v}</Axis
      >
    {/each}
    <Axis part="tick" fixed x={P.l} y={H - 6}>10 s ago</Axis>
    <Axis part="tick" fixed x={W - P.r} y={H - 6} text-anchor="end">now</Axis>
    <Axis part="base" x1={P.l} x2={W - P.r} y1={H - P.b} y2={H - P.b} />
    {#if guide}
      <Trace
        part="guide"
        data-guide={guide}
        x1={x(3)}
        x2={x(8.3)}
        y1={guideY[0]}
        y2={guideY[1]}
      />
      <Axis
        part="name"
        fixed
        x={x(3)}
        y={guideY[0] + (guide === 'glide' ? 18 : -8)}
        >{guide === 'glide' ? 'Glide up' : 'Hold'}</Axis
      >
    {/if}
    {#each parts as r, i (i)}
      {@const d = pathOf(i)}
      {#if d}
        <Trace part="line" unsure={r.u} data-run={r.u ? 'unsure' : 'ok'} {d} />
      {/if}
    {/each}
    {#if gap}
      <Trace
        part="silence"
        prefix="lt"
        strong={gap === 'noise'}
        x={gapFrom}
        y={P.t}
        width={Math.max(0, W - P.r - gapFrom)}
        height={H - P.b - P.t}
        data-testid="live-gap"
      />
      <Trace
        part="pill"
        x={pillX}
        y={P.t + 6}
        width={pillW}
        height="28"
        rx="14"
        data-testid="live-gap-pill"
      />
      <Axis
        part="name"
        fixed
        x={pillX + pillW / 2}
        y={P.t + 25}
        text-anchor="middle"
        data-testid="live-gap-label"
        >{gap === 'noise' ? 'Noise' : 'No voice'}</Axis
      >
    {/if}
    {#if hinting}
      <!-- kept while there is no free place, so it can be measured again -->
      <g bind:this={hint} visibility={placed === null ? 'hidden' : undefined}>
        <!-- a text each line: what lies under a short line is not over the words -->
        {#each placed?.lines ?? [HINT.join(' ')] as line, i (i)}
          <Axis
            part="say"
            x={P.l + 8}
            y={placed ? placed.y + i * placed.lineHeight : H / 2}
            >{`${line} `}</Axis
          >
        {/each}
      </g>
    {/if}
    {#each clamped as c (c.t)}
      <Trace
        part="past"
        data-testid="live-clamp"
        d={
          c.up
            ? `M ${x(c.t) - 6} ${P.t + 8} L ${x(c.t)} ${P.t + 2} L ${x(c.t) + 6} ${P.t + 8}`
            : `M ${x(c.t) - 6} ${H - P.b - 8} L ${x(c.t)} ${H - P.b - 2} L ${x(c.t) + 6} ${H - P.b - 8}`
        }
      />
    {/each}
    {#if target.kind === 'above' || target.kind === 'below'}
      <!-- over the line, with a halo, so the line never crosses it -->
      <Axis
        part="note"
        fixed
        thin
        x={P.l + 6}
        y={startLabelY(y(target.start), target.kind === 'above')}
        data-testid="start-label"
        >Start {target.start}</Axis
      >
    {/if}
    {#if last && !gap && current}
      <Trace part="now" x={x(last.t)} y={y(last.f)} />
    {/if}
    <!-- last, with a halo: neither the line nor the marker covers a name -->
    {#each PRESET_IDS as k (k)}
      {@const [lo, hi] = PITCH_PRESETS[k]}
      {#if hi > dom[0] && lo < dom[1]}
        <Axis
          part="note"
          fixed
          thin
          x={W - P.r - 8}
          y={(y(hi) + y(lo)) / 2 + 4}
          text-anchor="end"
          >{PRESET_SHORT[k]}</Axis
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
</style>
