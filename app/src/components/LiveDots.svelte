<script lang="ts">
  // The resonance lane's drawing (docs/design/mockups/live-reso.html): one dot per vowel on the pitch trace's time axis,
  // higher is brighter, older ones smaller and paler. No line through them and no number. A screen reader gets one image
  // with a short summary.
  import {
    DOT_DOMAIN,
    dotWords,
    type Dot,
    type DotTarget,
  } from '../lib/livedots';
  import { HOP_S } from '../lib/livepitch';
  import { bandFill, bandStroke } from '../lib/livebands';
  import LiveBandDefs from './LiveBandDefs.svelte';

  let {
    dots = [],
    from = 0,
    target,
    gapFrom = null,
    ready = false,
  }: {
    dots?: Dot[];
    /** The pitch frame at the left edge of the 10 s window. */
    from?: number;
    target: DotTarget;
    /** Where the silence began (s from the left edge), null while there is a voice. */
    gapFrom?: number | null;
    ready?: boolean;
  } = $props();

  let measured = $state(340);
  // 0 while the lane is not laid out
  const W = $derived(measured || 340);
  let windowH = $state(800);
  const H = $derived(windowH < 700 ? 84 : 104);
  const P = { l: 34, r: 10, t: 6, b: 6 };
  const w = $derived(W - P.l - P.r);
  const [lo, hi] = DOT_DOMAIN;
  const x = (t: number) => P.l + (t / 10) * w;
  const y = (v: number) =>
    H -
    P.b -
    ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (H - P.t - P.b);
  const shown = $derived(
    dots
      .map((d) => ({ ...d, at: d.t - from * HOP_S }))
      .filter((d) => d.at >= 0 && d.at <= 10),
  );
  const marks = $derived(
    shown.map((d) => {
      const age = 10 - d.at;
      const v = d.v - target.ref;
      return {
        t: d.t,
        cx: x(d.at),
        cy: y(v),
        r: 5.5 - age * 0.2,
        o: Math.max(0.5, 1 - age * 0.05).toFixed(2),
        // off the scale: an open arrow at the edge
        off: v > hi ? 1 : v < lo ? -1 : 0,
      };
    }),
  );
  const band = $derived(target.band);
  const zero = $derived(y(0));
</script>

<svelte:window bind:innerHeight={windowH} />

<div class="dots" data-testid="live-dots" bind:clientWidth={measured}>
  <svg
    viewBox="0 0 {W} {H}"
    role="img"
    aria-label={dotWords(shown, target, ready)}
  >
    <LiveBandDefs prefix="ld" />
    <rect
      x={P.l}
      y={P.t}
      width={w}
      height={H - P.t - P.b}
      fill="var(--surface-2)"
    />
    {#if band}
      {@const a = y(band.hi)}
      {@const b = y(band.lo)}
      {@const stroke = band.preset ? bandStroke(band.preset) : 'var(--accent-data)'}
      <rect
        data-testid="dot-band"
        x={P.l}
        y={a}
        width={w}
        height={b - a}
        fill={
          band.preset
            ? bandFill(band.preset, false, 'ld')
            : 'var(--accent-soft)'
        }
      />
      {#each [a, b] as ly (ly)}
        <line
          x1={P.l}
          x2={W - P.r}
          y1={ly}
          y2={ly}
          {stroke}
          stroke-width="2"
          stroke-dasharray="6 4"
        />
      {/each}
    {:else if target.start}
      {#if target.shade}
        <rect
          data-testid="dot-shade"
          x={P.l}
          y={target.shade === 'above' ? P.t : zero}
          width={w}
          height={target.shade === 'above' ? zero - P.t : H - P.b - zero}
          fill="var(--accent-soft)"
        />
      {/if}
      <line
        data-testid="dot-start"
        x1={P.l}
        x2={W - P.r}
        y1={zero}
        y2={zero}
        stroke="var(--accent-data)"
        stroke-width="2"
        stroke-dasharray="6 4"
      />
      <text x={P.l - 6} y={zero + 4} text-anchor="end">Start</text>
    {/if}
    {#if gapFrom !== null}
      <rect
        data-testid="dot-gap"
        x={x(gapFrom)}
        y={P.t}
        width={Math.max(0, W - P.r - x(gapFrom))}
        height={H - P.t - P.b}
        fill="url(#ld-n)"
        fill-opacity=".5"
      />
    {/if}
    {#each marks as m (m.t)}
      {#if m.off}
        <path
          data-dot="off"
          d="M{m.cx - 5} {m.cy + m.off * 7}l5 {-m.off * 7}l5 {m.off * 7}"
          fill="none"
          stroke="var(--you)"
          stroke-width="2.5"
          stroke-opacity={m.o}
        />
      {:else}
        <circle
          data-dot="on"
          cx={m.cx}
          cy={m.cy}
          r={m.r}
          fill="var(--you)"
          fill-opacity={m.o}
          stroke="var(--surface)"
        />
      {/if}
    {/each}
    {#if ready}
      <text class="say" x={P.l + w / 2} y={P.t + 24} text-anchor="middle"
        >Each vowel is a dot</text
      >
    {/if}
  </svg>
</div>

<style>
  .dots {
    min-width: 0;
  }
  svg {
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
  text.say {
    font-size: 14px;
    fill: var(--text);
  }
</style>
