<script lang="ts">
  import { resPct, fmtRes } from '../lib/resonance';
  import VoiceStrip from '../design/VoiceStrip.svelte';
  import { kde } from '../lib/kde';
  import type { Bands } from '../lib/bands';
  import type { Reference } from '../lib/reference';

  // One measure against the reference voices: their densities (kernel density, Silverman bandwidth; pitch on a log axis)
  // and you among them.
  let {
    metric,
    reference,
    value,
    ci,
    female,
    male,
    label,
    p90,
    labels = false,
    hollow = false,
  }: {
    metric: 'f0' | 'scale';
    reference: Reference | null;
    value: number;
    ci: [number, number] | null;
    female: Bands | null;
    male: Bands | null;
    label: string;
    /** Upper range of the pitch (9 in 10 voiced moments are below it): a short tick on the axis. */
    p90?: number | null;
    /** Draw "Female" and "Male" at their ridges (the result and session pages). */
    labels?: boolean;
    /** "Not compared": your marker is hollow and its range dashed (docs/design/bad-recordings.md). */
    hollow?: boolean;
  } = $props();

  const log = $derived(metric === 'f0');
  const dom = $derived.by(() => {
    const d = log ? [80, 320] : [0.78, 1.32];
    const lo = Math.min(d[0], ci?.[0] ?? value, value);
    const hi = Math.max(d[1], ci?.[1] ?? value, value, p90 ?? value);
    return [lo, hi] as [number, number];
  });
  const grid = $derived(
    Array.from({ length: 81 }, (_, i) =>
      log
        ? dom[0] * Math.pow(dom[1] / dom[0], i / 80)
        : dom[0] + ((dom[1] - dom[0]) * i) / 80,
    ),
  );
  const dens = (g: 'F' | 'M') => {
    if (!reference) return grid.map(() => 0);
    const vals = reference[metric].filter((_, i) => reference.label[i] === g);
    // pitch is smoothed on the log axis, where its distribution is symmetric
    return log ? kde(vals.map(Math.log), grid.map(Math.log)) : kde(vals, grid);
  };
  const dF = $derived(dens('F'));
  const dM = $derived(dens('M'));
  // the tick sets of the mockup: five or six labels when the strip is wide enough, three or four when narrow
  const ticks = (narrow: boolean) =>
    log
      ? narrow
        ? [100, 150, 200, 300]
        : [100, 150, 200, 250, 300]
      : narrow
        ? [0.8, 1.0, 1.2]
        : [0.8, 0.9, 1.0, 1.1, 1.2, 1.3];
  const fmt = (v: number) => (log ? v.toFixed(0) : String(resPct(v)));
  const summary = $derived(
    `${label}: you ${fmt(value)}${ci ? `, 95% range ${fmt(ci[0])} to ${fmt(ci[1])}` : ''}${hollow ? ', not compared' : ''}. Middle half of ` +
      [
        female &&
          `female comparison voices ${fmt(female.p25)} to ${fmt(female.p75)}`,
        male && `male comparison voices ${fmt(male.p25)} to ${fmt(male.p75)}`,
      ]
        .filter(Boolean)
        .join(', ') +
      '.' +
      (p90 && Number.isFinite(p90) ? ` Upper range (p90) ${fmt(p90)}.` : ''),
  );
</script>

<VoiceStrip
  {log}
  {dom}
  {grid}
  densities={reference ? [dF, dM] : null}
  {female}
  {male}
  {value}
  {ci}
  {p90}
  {ticks}
  tickText={(v) => (log ? v : resPct(v))}
  {summary}
  {labels}
  {hollow}
/>
