<script lang="ts">
  import { resPct } from '../lib/resonance';
  // A small static map of the comparison voices (grey: no labels here) with your goal on it: the target area, where you
  // started, where you are (with the 95% range), favourite voices as stars, and lettered picks on the compare page.
  // Mockups: docs/design/mockups/goal-edit.html, goal-mix.html (freeMap). The full map is the Map page.
  import type { Reference } from '../lib/reference';
  import Axis from '../design/Axis.svelte';
  import Mark from '../design/Mark.svelte';
  import TargetBand from '../design/TargetBand.svelte';

  export interface MapPick {
    f0: number;
    sc: number;
    l: string;
  }
  let {
    reference,
    goal = null,
    start = null,
    you = null,
    favs = [],
    picks = [],
    strips = null,
    xd = [115, 260],
    yd = [0.86, 1.18],
    xticks = [120, 150, 180, 210, 240],
    h = 260,
    label,
  }: {
    reference: Reference | null;
    /** Target bands; null on an axis: the whole axis. */
    goal?: { f0: [number, number] | null; sc: [number, number] | null } | null;
    start?: { f0: number; sc: number } | null;
    you?: {
      f0: number;
      sc: number;
      f0ci: [number, number] | null;
      scci: [number, number] | null;
    } | null;
    /** Favourite voices as [pitch, scale]. */
    favs?: [number, number][];
    picks?: MapPick[];
    /** Grey bands: the pitch range and resonance range of the voices being compared. */
    strips?: {
      f0: [number, number] | null;
      sc: [number, number] | null;
    } | null;
    xd?: [number, number];
    yd?: [number, number];
    xticks?: number[];
    h?: number;
    label: string;
  } = $props();

  let cw = $state(0);
  const W = $derived(Math.max(260, cw || 320));
  const P = { l: 52, r: 14, t: 20, b: 46 };
  // the axes widen to hold you, your start and the target, so nothing is drawn outside the frame
  const dx = $derived.by((): [number, number] => {
    const v = [xd[0], xd[1]];
    for (const q of [
      start?.f0,
      you?.f0,
      you?.f0ci?.[0],
      you?.f0ci?.[1],
      goal?.f0?.[0],
      goal?.f0?.[1],
    ])
      if (q && q > 0) v.push(q);
    return [
      Math.min(...v) * (v.length > 2 ? 0.97 : 1),
      Math.max(...v) * (v.length > 2 ? 1.03 : 1),
    ];
  });
  const dy = $derived.by((): [number, number] => {
    const v = [yd[0], yd[1]];
    for (const q of [
      start?.sc,
      you?.sc,
      you?.scci?.[0],
      goal?.sc?.[0],
      goal?.sc?.[1],
    ])
      if (q && q > 0) v.push(q);
    return [
      Math.min(...v) - (v.length > 2 ? 0.02 : 0),
      Math.max(...v) + (v.length > 2 ? 0.02 : 0),
    ];
  });
  const lx = $derived(
    (v: number) =>
      P.l +
      ((Math.log(Math.min(dx[1], Math.max(dx[0], v))) - Math.log(dx[0])) /
        (Math.log(dx[1]) - Math.log(dx[0]))) *
        (W - P.l - P.r),
  );
  const ly = $derived(
    (v: number) =>
      h -
      P.b -
      ((Math.min(dy[1], Math.max(dy[0], v)) - dy[0]) / (dy[1] - dy[0])) *
        (h - P.t - P.b),
  );
  // Letters are 22 px discs; where voices are close they would overlap, so the discs are pushed apart (never off the plot)
  // and a thin leader line joins each moved disc to its true position, marked by a small dot.
  const PR = 11;
  const placed = $derived.by(() => {
    const q = picks.map((p) => ({
      l: p.l,
      x0: lx(p.f0),
      y0: ly(p.sc),
      x: lx(p.f0),
      y: ly(p.sc),
    }));
    const gap = 2 * PR + 3;
    const minX = P.l + PR;
    const maxX = W - P.r - PR;
    const minY = P.t + PR;
    const maxY = h - P.b - PR;
    for (let pass = 0; pass < 80; pass++) {
      let moved = false;
      for (let i = 0; i < q.length; i++)
        for (let j = i + 1; j < q.length; j++) {
          let dx2 = q[j].x - q[i].x;
          let dy2 = q[j].y - q[i].y;
          let d = Math.hypot(dx2, dy2);
          if (d >= gap) continue;
          if (d < 0.01) {
            dx2 = 0;
            dy2 = 1;
            d = 1;
          }
          const k = (gap - d) / 2 / d;
          q[i].x -= dx2 * k;
          q[i].y -= dy2 * k;
          q[j].x += dx2 * k;
          q[j].y += dy2 * k;
          moved = true;
        }
      for (const a of q) {
        a.x = Math.min(maxX, Math.max(minX, a.x));
        a.y = Math.min(maxY, Math.max(minY, a.y));
      }
      if (!moved) break;
    }
    return q.map((a) => ({
      ...a,
      off: Math.hypot(a.x - a.x0, a.y - a.y0) > 4,
    }));
  });
  const dots = $derived.by(() => {
    if (!reference) return '';
    let d = '';
    for (let i = 0; i < reference.n; i++) {
      const f = reference.f0[i];
      const s = reference.scale[i];
      if (f < dx[0] || f > dx[1] || s < dy[0] || s > dy[1]) continue;
      d += `M${lx(f).toFixed(1)} ${ly(s).toFixed(1)}h0`;
    }
    return d;
  });
  const xt = $derived(xticks.filter((t) => t >= dx[0] && t <= dx[1]));
  const yt = $derived.by(() => {
    const out: number[] = [];
    for (let v = Math.ceil(dy[0] / 0.05) * 0.05; v <= dy[1] + 1e-9; v += 0.05)
      out.push(Number(v.toFixed(2)));
    return out;
  });
</script>

<div class="gm" bind:clientWidth={cw}>
  <svg
    viewBox="0 0 {W} {h}"
    role="img"
    aria-label={label}
    style="height:{h}px"
    data-testid="goal-map"
  >
    {#each xt as t (t)}
      <Axis part="grid" x1={lx(t)} x2={lx(t)} y1={P.t} y2={h - P.b} />
      <Axis fixed part="tick" x={lx(t)} y={h - P.b + 16} text-anchor="middle"
        >{t}</Axis
      >
    {/each}
    {#each yt as t (t)}
      <Axis part="grid" x1={P.l} x2={W - P.r} y1={ly(t)} y2={ly(t)} />
      <Axis fixed part="tick" x={P.l - 8} y={ly(t) + 4} text-anchor="end"
        >{resPct(t)}</Axis
      >
    {/each}
    {#if strips?.f0}
      <Mark
        kind="span"
        x={lx(strips.f0[0])}
        y={P.t}
        width={lx(strips.f0[1]) - lx(strips.f0[0])}
        height={h - P.t - P.b}
      />
    {/if}
    {#if strips?.sc}
      <Mark
        kind="span"
        x={P.l}
        y={ly(strips.sc[1])}
        width={W - P.l - P.r}
        height={ly(strips.sc[0]) - ly(strips.sc[1])}
      />
    {/if}
    <Mark kind="voices" x={0} d={dots} />
    {#if goal && (goal.f0 || goal.sc)}
      {@const x0 = lx(goal.f0 ? goal.f0[0] : dx[0])}
      {@const x1 = lx(goal.f0 ? goal.f0[1] : dx[1])}
      {@const y0 = ly(goal.sc ? goal.sc[1] : dy[1])}
      {@const y1 = ly(goal.sc ? goal.sc[0] : dy[0])}
      <TargetBand
        look="area"
        x={x0}
        y={y0}
        width={x1 - x0}
        height={y1 - y0}
        data-testid="goal-map-target"
      />
    {/if}
    {#if start}
      <Mark kind="start" x={lx(start.f0)} y={ly(start.sc)} />
    {/if}
    {#if you?.f0ci && you.scci}
      {@const a = lx(you.f0ci[0])}
      {@const b = lx(you.f0ci[1])}
      {@const t = ly(Math.min(dy[1], you.scci[1]))}
      {@const bt = ly(you.scci[0])}
      <Mark
        kind="you-range"
        x={a}
        y={t}
        width={Math.max(4, b - a)}
        height={Math.max(4, bt - t)}
      />
    {/if}
    {#each placed as p (p.l)}
      <Mark
        kind="voice"
        letter={p.l}
        x={p.x}
        y={p.y}
        from={p.off ? { x: p.x0, y: p.y0 } : undefined}
        data-testid="goal-map-pick"
        data-l={p.l}
      />
    {/each}
    {#if you}
      {@const cx = lx(you.f0)}
      {@const cy = ly(you.sc)}
      <Mark kind="you" large x={cx} y={cy} data-testid="goal-map-you" />
      <Mark
        kind="you-label"
        x={Math.min(cx + 14, W - P.r - 44)}
        y={Math.min(cy + 24, h - P.b - 8)}
        >You</Mark
      >
    {/if}
    <!-- stars last: never hidden under a selected voice or you (round 1 critique) -->
    {#each favs as f, i (i)}
      <Mark
        kind="favourite"
        x={lx(f[0])}
        y={ly(f[1])}
        data-testid="goal-map-fav"
      />
    {/each}
    <Axis
      fixed
      part="name"
      x={(P.l + W - P.r) / 2}
      y={h - 8}
      text-anchor="middle"
    >
      Pitch (Hz)
    </Axis>
    <Axis fixed part="name" x={P.l} y={h - 8}>← lower</Axis>
    <Axis fixed part="name" x={W - P.r} y={h - 8} text-anchor="end">
      higher →
    </Axis>
    <g transform="translate(13 {(P.t + h - P.b) / 2}) rotate(-90)">
      <Axis fixed part="name" text-anchor="middle">Resonance</Axis>
    </g>
    <Axis fixed part="note" x={P.l + 6} y={P.t + 14}>↑ brighter</Axis>
    <Axis fixed part="note" x={P.l + 6} y={h - P.b - 8}>↓ darker</Axis>
  </svg>
</div>

<style>
  .gm {
    width: 100%;
  }
  svg {
    display: block;
    width: 100%;
    overflow: visible;
  }
</style>
