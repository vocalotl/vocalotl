<script lang="ts">
  // Weight and breathiness on Progress (docs/design/mockups/progress.html?q=...): change from the person's own baseline,
  // one chart per measure, the first 3 recordings shaded as the baseline, the noise band, outside-band points filled.
  // Display only: no verdict, no rule, no comparison with other voices (lib/voicequality.ts).
  import { dateText } from '../lib/dates';
  import type { Session } from '../lib/storage';
  import {
    BASELINE_N,
    chartCaption,
    spanFor,
    voiceQuality,
    type VqKind,
    type VqMeasure,
  } from '../lib/voicequality';
  import { REASON_TEXT } from '../lib/quality';
  import { leftOut } from '../lib/progress';
  import Axis from '../design/Axis.svelte';
  import Button from '../design/Button.svelte';
  import Notice from '../design/Notice.svelte';
  import Trend from '../design/Trend.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Legend from '../design/Legend.svelte';
  import Mark from '../design/Mark.svelte';
  import Card from '../design/Card.svelte';
  import Badge from '../design/Badge.svelte';
  import VoiceQualityHow from './VoiceQualityHow.svelte';
  import Activity from '@lucide/svelte/icons/activity';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import Hourglass from '@lucide/svelte/icons/hourglass';
  import Info from '@lucide/svelte/icons/info';
  import Scale from '@lucide/svelte/icons/scale';
  import Wind from '@lucide/svelte/icons/wind';

  let { oldest }: { oldest: Session[] } = $props();

  const vq = $derived(voiceQuality(oldest));
  const CHARTS: {
    kind: VqKind;
    name: string;
    icon: typeof Scale;
  }[] = [
    { kind: 'weight', name: 'Weight', icon: Scale },
    { kind: 'breath', name: 'Breathiness', icon: Wind },
  ];
  // Recordings counted for the "you have n" text: the most on one setup, either measure.
  const have = $derived(
    Math.max(
      0,
      ...[vq.weight, vq.breath].flatMap((m) => m.points.map((p) => p.nOnSetup)),
    ),
  );
  const ready = $derived(!!vq.weight.baseline || !!vq.breath.baseline);
  let howOpen = $state(false);

  const day = (t: number) => dateText(t);
  const mark = (x: number) => (x < 0 ? '\u2212' : x > 0 ? '+' : '');

  // Drawing: points are evenly spaced by recording, oldest left.
  const L = 44;
  const R = 12;
  const T = 14;
  const W = 720;
  function chart(m: VqMeasure) {
    const shown = m.points.filter(
      (p) =>
        p.state === 'compared' ||
        p.state === 'device' ||
        p.state === 'excluded',
    );
    // the strip under the chart holds the points that have no change from the baseline: other mic, or left out with no baseline on this setup
    const strip = (p: (typeof shown)[number]) =>
      p.state === 'device' || (p.state === 'excluded' && p.change === null);
    const dev = shown.some(strip);
    const H = 190 + (dev ? 16 : 0);
    const B = 30 + (dev ? 16 : 0);
    const span = spanFor(
      m.bandDb,
      shown.map((p) => p.change ?? 0),
    );
    const n = shown.length;
    const step = (W - L - R) / Math.max(n, 1);
    const x = (i: number) => L + step * (i + 0.5);
    const y = (v: number) =>
      T +
      (H - T - B) *
        (1 - (Math.max(-span, Math.min(span, v)) + span) / (2 * span));
    const every = Math.max(1, Math.ceil(n / 7));
    const nb = shown.filter((p) => p.inBaseline).length;
    const hidden = m.points.filter(
      (p) => p.state === 'quiet' || p.state === 'f0',
    ).length;
    const left = leftOut(shown.filter((p) => p.state === 'excluded'));
    return {
      shown,
      dev,
      strip,
      H,
      B,
      span,
      n,
      step,
      x,
      y,
      every,
      nb,
      hidden,
      left,
    };
  }
  const aria = (m: VqMeasure, name: string, c: ReturnType<typeof chart>) =>
    `${name} change from baseline over ${c.n} recordings, with the noise band of plus or minus ${m.bandDb.toFixed(1)} decibels. ${chartCaption(m)}.${c.left.said}`;
</script>

{#if ready}
  <div class="vqp" data-testid="vq-progress">
    <div class="vqphead">
      <h2>Weight and breathiness</h2>
      <Badge icon={FlaskConical}>Experimental</Badge>
    </div>
    {#each CHARTS as ch (ch.kind)}
      {@const m = vq[ch.kind]}
      {@const c = chart(m)}
      <Card
        as="section"
        aria-labelledby="vqp-{ch.kind}"
        data-testid="vq-chart-{ch.kind}"
      >
        <CardHead
          icon={ch.icon}
          iconSize={16}
          title={ch.name}
          id="vqp-{ch.kind}"
          level={3}
          wrap
        >
          <span class="xs muted unit">dB from baseline</span>
        </CardHead>
        {#if !m.baseline}
          <Notice kind="idle" icon={Hourglass}><b>No baseline</b></Notice>
        {:else}
          <svg
            width="100%"
            viewBox="0 0 {W} {c.H}"
            role="img"
            aria-label={aria(m, ch.name, c)}
          >
            <Mark
              kind="span"
              x={L}
              y={c.y(m.bandDb)}
              width={W - L - R}
              height={c.y(-m.bandDb) - c.y(m.bandDb)}
            />
            {#if c.nb}
              <Mark
                kind="period"
                x={c.x(0) - c.step / 2}
                y={T}
                width={c.step * c.nb}
                height={c.H - T - c.B}
              />
              <Axis
                part="tick"
                fixed
                x={c.x(0) - c.step / 2 + (c.step * c.nb) / 2}
                y={T + 11}
                text-anchor="middle">Baseline</Axis
              >
            {/if}
            <Trend part="zero" x1={L} x2={W - R} y1={c.y(0)} y2={c.y(0)} />
            {#each [-c.span, 0, c.span] as t (t)}
              <Axis
                part="tick"
                fixed
                x={L - 6}
                y={c.y(t) + 4}
                text-anchor="end">{mark(t)}{Math.abs(t)}</Axis
              >
            {/each}
            <Axis
              part="tick"
              fixed
              x={L - 6}
              y={c.H - c.B + 22}
              text-anchor="end">dB</Axis
            >
            {#each c.shown as p, i (p.id)}
              {#if c.strip(p)}
                <Mark
                  kind="other-mic-session"
                  x={c.x(i)}
                  y={c.H - c.B + 10}
                />
                {#if p.why && p === c.left.written}
                  <Axis
                    part="tick"
                    fixed
                    x={c.x(i)}
                    y={c.H - c.B - 4}
                    text-anchor="middle"
                    data-testid="vq-hollow-label">{REASON_TEXT[p.why]}</Axis
                  >
                {/if}
              {:else if p.state === 'excluded' && p.why}
                <!-- left out of the baseline and every comparison: hollow, dashed, named -->
                <Mark
                  kind="other-mic"
                  x={c.x(i)}
                  y={c.y(p.change as number)}
                  data-testid="vq-hollow"
                />
                {#if p === c.left.written}
                  <Axis
                    part="tick"
                    fixed
                    x={c.x(i)}
                    y={c.y(p.change as number) - 12}
                    text-anchor="middle"
                    data-testid="vq-hollow-label">{REASON_TEXT[p.why]}</Axis
                  >
                {/if}
              {:else}
                <Mark
                  kind={p.out ? 'outside' : 'inside'}
                  x={c.x(i)}
                  y={c.y(p.change as number)}
                />
              {/if}
              {#if i % c.every === 0}
                <Axis
                  part="tick"
                  fixed
                  x={c.x(i)}
                  y={c.H - 6}
                  text-anchor="middle">{day(p.t)}</Axis
                >
              {/if}
            {/each}
          </svg>
          <div class="small muted" data-testid="vq-caption-{ch.kind}">
            {chartCaption(m)}
            {#if c.hidden}
              {chartCaption(m) ? ' · ' : ''}{c.hidden} not shown
            {/if}
          </div>
        {/if}
      </Card>
    {/each}
    <Legend size="xs" near={2}>
      <li><Mark kind="inside" />Within noise</li>
      <li><Mark kind="outside" />Outside band</li>
      <li><Mark kind="noise-band" />Noise band</li>
      {#if vq.weight.points
        .concat(vq.breath.points)
        .some((p) => p.state === 'excluded')}
        <li><Mark kind="other-mic" />Not compared</li>
      {/if}
      {#if vq.weight.points
        .concat(vq.breath.points)
        .some((p) => p.state === 'device')}
        <li><Mark kind="other-mic-session" />Other mic</li>
      {/if}
    </Legend>
    <div class="how">
      <Button variant="ghost" icon={Info} onclick={() => (howOpen = true)}
        >How this is measured</Button
      >
    </div>
    <VoiceQualityHow bind:open={howOpen} />
  </div>
{:else}
  <Card as="section" aria-labelledby="vqp-h" data-testid="vq-progress-nobase">
    <CardHead icon={Activity} title="Weight and breathiness" id="vqp-h" wrap>
      <Badge icon={FlaskConical}>Experimental</Badge>
    </CardHead>
    <Notice kind="idle" icon={Hourglass}>
      <b>No baseline {Math.min(have, BASELINE_N)}/{BASELINE_N}</b>
    </Notice>
  </Card>
{/if}

<style>
  .vqp {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .vqphead {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    flex-wrap: wrap;
    margin-top: var(--sp-4);
  }
  .vqphead h2 {
    margin: 0;
  }
  .unit {
    margin-left: auto;
  }
  .how {
    align-self: flex-start;
  }
</style>
