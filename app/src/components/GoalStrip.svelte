<script lang="ts">
  // One part on its own axis: where you started (dashed), where you are now (diamond with its 95% range) and what the goal
  // asks: a target band (two draggable ends when `editable`), an arrow for Raise or Lower, a zone for Keep.
  // Mockups: docs/design/mockups/goal-edit.html (bandEditor, dirStrip), home-goal.html.
  import { scaleLinear } from 'd3-scale';
  import { hzTicks } from '../lib/progress';
  import {
    PARTS,
    fmtPart,
    unitOf,
    type Objective,
    type PartId,
  } from '../lib/goal';
  import Axis from '../design/Axis.svelte';
  import Mark from '../design/Mark.svelte';
  import RangeSlider from '../design/RangeSlider.svelte';
  import TargetBand from '../design/TargetBand.svelte';

  let {
    part,
    obj,
    base,
    now,
    ci = null,
    baseCi = null,
    editable = false,
    labels = false,
    hollow = false,
    onband,
  }: {
    part: PartId;
    obj: Objective | 'explore';
    base: number | null;
    now: number | null;
    ci?: [number, number] | null;
    baseCi?: [number, number] | null;
    /** Target ends can be dragged and moved with the arrow keys. */
    editable?: boolean;
    /** "Start" and "Now" written above their marks (the editor; Home has a legend). */
    labels?: boolean;
    /** "Not compared": the now marker is hollow and its range dashed (docs/design/bad-recordings.md). */
    hollow?: boolean;
    onband?: (lo: number, hi: number) => void;
  } = $props();

  const meta = $derived(PARTS[part]);
  let cw = $state(0);
  const W = $derived(Math.max(240, cw || 320));
  const PAD = 12;
  const H = $derived(labels ? 78 : 56);
  const Y = $derived(labels ? 38 : 26);

  const band = $derived(
    obj !== 'explore' && obj.o === 'target' ? { lo: obj.lo, hi: obj.hi } : null,
  );
  let frozen = $state<[number, number] | null>(null);
  const dom = $derived.by((): [number, number] => {
    if (frozen) return frozen;
    const vs = [meta.dom[0], meta.dom[1]];
    for (const v of [
      base,
      now,
      ci?.[0],
      ci?.[1],
      band?.lo,
      band?.hi,
      baseCi?.[0],
      baseCi?.[1],
    ])
      if (v !== null && v !== undefined && Number.isFinite(v) && v > 0)
        vs.push(v);
    let lo = Math.min(...vs);
    let hi = Math.max(...vs);
    // a little room beyond the outermost value, on the axis's own scale
    if (meta.log) {
      const pad = Math.exp(Math.log(hi / lo) * 0.04);
      lo = Math.min(meta.dom[0], lo / pad);
      hi = Math.max(meta.dom[1], hi * pad);
    } else {
      const pad = (hi - lo) * 0.04;
      lo = Math.min(meta.dom[0], lo - pad);
      hi = Math.max(meta.dom[1], hi + pad);
    }
    return [lo, hi];
  });
  const x = $derived.by(() => {
    const [a, b] = dom;
    const span = W - 2 * PAD;
    return meta.log
      ? (v: number) =>
          PAD +
          ((Math.log(Math.min(b, Math.max(a, v))) - Math.log(a)) /
            (Math.log(b) - Math.log(a))) *
            span
      : (v: number) =>
          PAD + ((Math.min(b, Math.max(a, v)) - a) / (b - a)) * span;
  });
  const inv = (px: number) => {
    const [a, b] = dom;
    const f = Math.min(1, Math.max(0, (px - PAD) / (W - 2 * PAD)));
    return meta.log
      ? Math.exp(Math.log(a) + f * (Math.log(b) - Math.log(a)))
      : a + f * (b - a);
  };
  const ticks = $derived(
    meta.log
      ? hzTicks(dom[0], dom[1])
      : scaleLinear()
          .domain(dom)
          .ticks(W < 380 ? 4 : 5),
  );
  const tickText = (t: number) => fmtPart(meta, t);

  const xs = $derived(base === null ? null : x(base));
  const xn = $derived(now === null ? null : x(now));
  // Start and Now labels: centred over their marks; when the marks are close each label leans away from the other so they
  // never overlap, and both stay clear of the target ends (which sit on the axis line, below the labels).
  const close = $derived(xs !== null && xn !== null && Math.abs(xs - xn) < 52);
  const startAnchor = $derived(
    close && xs !== null && xn !== null
      ? xs <= xn
        ? 'end'
        : 'start'
      : 'middle',
  );
  const nowAnchor = $derived(
    close ? (startAnchor === 'end' ? 'start' : 'end') : 'middle',
  );
  const startDx = $derived(
    startAnchor === 'end' ? -4 : startAnchor === 'start' ? 4 : 0,
  );
  const nowDx = $derived(
    nowAnchor === 'end' ? -4 : nowAnchor === 'start' ? 4 : 0,
  );

  const label = $derived.by(() => {
    const u = unitOf(meta);
    const f = (v: number) => `${fmtPart(meta, v)}${u ? ' ' + u : ''}`;
    const bits = [meta.name];
    if (band) bits.push(`target ${f(band.lo)} to ${f(band.hi)}`);
    else if (obj !== 'explore' && obj.o === 'raise')
      bits.push('aim higher than the start');
    else if (obj !== 'explore' && obj.o === 'lower')
      bits.push('aim lower than the start');
    else if (obj !== 'explore' && obj.o === 'keep')
      bits.push('stay near the start');
    if (base !== null) bits.push(`start ${f(base)}`);
    if (now !== null) bits.push(`now ${f(now)}`);
    if (hollow) bits.push('not compared');
    return bits.join(', ');
  });

  const unit = $derived(unitOf(meta) ? ` ${unitOf(meta)}` : '');
  const thumbs = $derived(
    editable && band
      ? (
          [
            ['lo', band.lo, 'lower end'],
            ['hi', band.hi, 'upper end'],
          ] as const
        ).map(([id, value, end]) => ({
          id,
          value,
          label: `${meta.name} target, ${end}`,
          text: `${fmtPart(meta, value)}${unit}`,
          testid: `thumb-${part}-${id}`,
        }))
      : [],
  );
  function setEnd(id: string, v: number) {
    if (band) onband?.(id === 'lo' ? v : band.lo, id === 'hi' ? v : band.hi);
  }
</script>

<div bind:clientWidth={cw}>
  <RangeSlider
    {thumbs}
    min={dom[0]}
    max={dom[1]}
    step={meta.step}
    gap={2 * meta.step}
    y={Y}
    position={(v) => x(v) / W}
    valueAt={(share) => inv(share * W)}
    onchange={setEnd}
    onhold={(held) => (frozen = held ? dom : null)}
    data-testid="strip-{part}"
  >
    <svg
      viewBox="0 0 {W} {H}"
      role="img"
      aria-label={label}
      style="height:{H}px"
    >
      {#each ticks as t (t)}
        {#if editable}
          <Axis part="grid" x1={x(t)} x2={x(t)} y1={Y - 14} y2={Y + 14} />
        {/if}
        <Axis fixed part="tick" x={x(t)} y={H - 2} text-anchor="middle"
          >{tickText(t)}</Axis
        >
      {/each}
      <Axis part="track" x1={PAD} x2={W - PAD} y1={Y} y2={Y} />
      {#if band}
        <TargetBand
          look="band"
          x={x(band.lo)}
          y={Y - 12}
          width={Math.max(2, x(band.hi) - x(band.lo))}
          height={24}
          data-testid="strip-band"
        />
      {/if}
      {#if obj !== 'explore' &&
      (obj.o === 'raise' || obj.o === 'lower') &&
      xs !== null}
        {@const d = obj.o === 'raise' ? 1 : -1}
        {@const ex = Math.min(W - PAD - 2, Math.max(PAD + 2, xs + d * W * 0.22))}
        <TargetBand look="toward" x={xs} y={Y} width={ex - xs} />
      {/if}
      {#if obj !== 'explore' && obj.o === 'keep' && xs !== null}
        {@const lo = baseCi ? x(baseCi[0]) - 6 : xs - 10}
        {@const hi = baseCi ? x(baseCi[1]) + 6 : xs + 10}
        <TargetBand
          look="near"
          x={lo}
          y={Y - 10}
          width={Math.max(8, hi - lo)}
          height={20}
        />
      {/if}
      {#if xs !== null}
        <Mark
          kind="start-line"
          x={xs}
          y={Y}
          height={32}
          data-testid="strip-start"
        />
        {#if labels}
          <Axis
            fixed
            part="tick"
            strong
            x={xs + startDx}
            y={Y - 24}
            text-anchor={startAnchor}
            data-testid="strip-start-label"
            >Start</Axis
          >
        {/if}
      {/if}
      {#if xn !== null && now !== null}
        {#if ci}
          <Mark
            kind="you-range"
            {hollow}
            x={x(ci[0])}
            y={Y}
            width={x(ci[1]) - x(ci[0])}
          />
        {/if}
        <Mark
          kind="you"
          {hollow}
          x={xn}
          y={Y}
          data-testid={hollow ? 'strip-hollow' : 'strip-now'}
        />
        {#if labels}
          <Axis
            fixed
            part="name"
            x={xn + nowDx}
            y={Y - 24}
            text-anchor={nowAnchor}
            data-testid="strip-now-label"
            >Now</Axis
          >
        {/if}
      {/if}
    </svg>
  </RangeSlider>
</div>

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
</style>
