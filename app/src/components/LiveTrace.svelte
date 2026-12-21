<script lang="ts">
  // The Live pitch trace (design: docs/design/mockups/live.html): three faint preset bands, the chosen target on top of
  // them (a solid band with dashed edges, or a start line with the target side shaded), a smoothed line that is dotted
  // while the reading is uncertain, and one overlay for no voice or noise that never changes the layout.
  import type { Frame } from '../lib/livepitch';
  import { PITCH_DOMAIN, PITCH_PRESETS, PRESET_IDS, PRESET_SHORT, type PitchTarget } from '../lib/livetarget';
  import { runs, smoothPath, tracePoints } from '../lib/livetrace';

  let {
    frames,
    from,
    target,
    guide = null,
    gap = null,
    current = false,
    label,
  }: {
    frames: Frame[];
    from: number;
    target: PitchTarget;
    guide?: 'glide' | 'hold' | null;
    gap?: 'silent' | 'noise' | null;
    current?: boolean;
    label: string;
  } = $props();

  let W = $state(340);
  const compact = $derived(W < 500);
  const H = $derived(compact ? 240 : 280);
  const P = { l: 34, r: 10, t: 10, b: 24 };
  const dom = $derived.by((): [number, number] => {
    let lo = PITCH_DOMAIN[0];
    let hi = PITCH_DOMAIN[1];
    if (target.kind === 'band') {
      lo = Math.min(lo, Math.floor(target.lo * 0.9));
      hi = Math.max(hi, Math.ceil(target.hi * 1.1));
    }
    return [lo, hi];
  });
  const lg = Math.log;
  const x = (t: number) => P.l + (t / 10) * (W - P.l - P.r);
  const y = (f: number) => {
    const c = Math.max(dom[0], Math.min(dom[1], f));
    return H - P.b - ((lg(c) - lg(dom[0])) / (lg(dom[1]) - lg(dom[0]))) * (H - P.b - P.t);
  };
  const w = $derived(W - P.l - P.r);
  const points = $derived(tracePoints(frames, from));
  const parts = $derived(runs(points));
  const last = $derived(points[points.length - 1]);
  const selected = $derived(target.kind === 'band' ? target.preset : null);
  const mid = $derived(
    target.kind === 'band' ? Math.sqrt(target.lo * target.hi) : target.kind === 'above' ? target.start * 1.12 : target.kind === 'below' ? target.start * 0.89 : 188,
  );
  const guideY = $derived(guide === 'glide' ? [y(mid / 1.3), y(mid * 1.12)] : [y(mid), y(mid)]);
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
  const ticks = [95, 145, 170, 230];
  const gapFrom = $derived(last ? x(last.t) : P.l);
</script>

<div class="trace" data-testid="live-trace" bind:clientWidth={W}>
  <svg viewBox="0 0 {W} {H}" role="img" aria-label={label}>
    <defs>
      <pattern id="lt-h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" fill="var(--surface-3)" />
        <line x1="0" y1="0" x2="0" y2="6" stroke="var(--text-muted)" stroke-opacity=".3" stroke-width="2" />
      </pattern>
      <pattern id="lt-k" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" fill="var(--surface-3)" />
        <line x1="0" y1="0" x2="0" y2="6" stroke="var(--text-muted)" stroke-opacity=".55" stroke-width="2.5" />
      </pattern>
      <pattern id="lt-n" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="var(--text-muted)" stroke-opacity=".45" stroke-width="2" />
      </pattern>
    </defs>
    {#each PRESET_IDS as k (k)}
      {@const [lo, hi] = PITCH_PRESETS[k]}
      {@const yt = y(Math.min(hi, dom[1]))}
      {@const yb = y(lo)}
      {@const sel = selected === k}
      <rect
        data-band={k}
        data-sel={sel ? 1 : 0}
        x={P.l}
        y={yt}
        width={w}
        height={yb - yt}
        fill={k === 'andro' ? `url(#lt-${sel ? 'k' : 'h'})` : `var(--${k === 'masc' ? 'male' : 'female'}-band${sel ? '-core' : ''})`}
        fill-opacity={sel ? 1 : 0.8}
      />
      {#if sel}
        {#each [yt, yb] as ly (ly)}
          <line x1={P.l} x2={W - P.r} y1={ly} y2={ly} stroke={k === 'masc' ? 'var(--male)' : k === 'fem' ? 'var(--female)' : 'var(--text-muted)'} stroke-width="2" stroke-dasharray="6 4" />
        {/each}
      {/if}
    {/each}
    {#if target.kind === 'above' || target.kind === 'below'}
      {@const ys = y(target.start)}
      {@const a = target.kind === 'above' ? P.t : ys}
      {@const b = target.kind === 'above' ? ys : H - P.b}
      <rect x={P.l} y={a} width={w} height={b - a} fill="var(--accent-soft)" fill-opacity=".55" />
      <line x1={P.l} x2={W - P.r} y1={ys} y2={ys} stroke="var(--accent-data)" stroke-width="2" stroke-dasharray="6 4" />
      <text x={P.l + 6} y={ys + (target.kind === 'above' ? -6 : 16)} class="bl">Start {target.start}</text>
    {:else if target.kind === 'band' && !target.preset}
      <rect x={P.l} y={y(target.hi)} width={w} height={y(target.lo) - y(target.hi)} fill="var(--accent-soft)" fill-opacity=".6" stroke="var(--accent-data)" stroke-width="2" stroke-dasharray="6 4" />
    {/if}
    {#each PRESET_IDS as k (k)}
      {@const [lo, hi] = PITCH_PRESETS[k]}
      <text x={W - P.r - 8} y={(y(Math.min(hi, dom[1])) + y(lo)) / 2 + 4} text-anchor="end" class="bl" class:h={k === 'andro'}>{PRESET_SHORT[k]}</text>
    {/each}
    {#each ticks as v (v)}
      <text x={P.l - 6} y={y(v) + 4} text-anchor="end">{v}</text>
    {/each}
    <text x={P.l} y={H - 6}>10 s ago</text>
    <text x={W - P.r} y={H - 6} text-anchor="end">now</text>
    <line x1={P.l} x2={W - P.r} y1={H - P.b} y2={H - P.b} stroke="var(--axis)" />
    {#if guide}
      <line data-guide={guide} x1={x(3)} x2={x(8.3)} y1={guideY[0]} y2={guideY[1]} stroke="var(--text)" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round" />
      <text x={x(3)} y={guideY[0] + (guide === 'glide' ? 18 : -8)} class="bl">{guide === 'glide' ? 'Glide up' : 'Hold'}</text>
    {/if}
    {#each parts as r, i (i)}
      {@const d = pathOf(i)}
      {#if d}
        <path d={d} fill="none" stroke="var(--surface)" stroke-opacity=".85" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" />
        <path data-run={r.u ? 'unsure' : 'ok'} d={d} fill="none" stroke="var(--accent-data)" stroke-width={r.u ? 3 : 3.5} stroke-dasharray={r.u ? '0.1 7' : undefined} stroke-linejoin="round" stroke-linecap="round" />
      {/if}
    {/each}
    {#if gap}
      <rect x={gapFrom} y={P.t} width={Math.max(0, W - P.r - gapFrom)} height={H - P.b - P.t} fill="url(#lt-n)" fill-opacity={gap === 'noise' ? 1 : 0.5} data-testid="live-gap" />
      <rect x={gapFrom + 8} y={P.t + 6} width={Math.max(0, W - P.r - gapFrom - 16)} height="28" rx="14" fill="var(--surface)" stroke="var(--border-strong)" />
      <text x={(gapFrom + W - P.r) / 2} y={P.t + 25} text-anchor="middle" class="gaplbl">{gap === 'noise' ? 'Noise' : 'No voice'}</text>
    {:else if !points.length}
      <text x={(P.l + W - P.r) / 2} y={H / 2} text-anchor="middle" class="empty">Speak and your pitch appears</text>
    {/if}
    {#if last && !gap && current}
      <circle cx={x(last.t)} cy={y(last.f)} r="11" fill="var(--you-halo)" />
      <circle cx={x(last.t)} cy={y(last.f)} r="6" fill="var(--accent-data)" stroke="var(--surface)" stroke-width="2.5" />
    {/if}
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
    font-weight: 600;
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
    font-weight: 600;
  }
  text.empty {
    fill: var(--text);
    font-size: 14px;
  }
</style>
