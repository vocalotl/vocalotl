<script lang="ts">
  // The "Weight and breathiness" card of a session (docs/design/mockups/session.html?q=...): the person's own change from
  // their baseline on the same setup, never compared with other voices. Display only (see lib/voicequality.ts).
  import type { Session } from '../lib/storage';
  import {
    BASELINE_N,
    limitText,
    signedDb,
    spanFor,
    verdictOf,
    voiceQuality,
    type VqKind,
    type VqMeasure,
    type VqPoint,
  } from '../lib/voicequality';
  import { REASON_TEXT } from '../lib/quality';
  import Card from '../design/Card.svelte';
  import ChangeRow from '../design/ChangeRow.svelte';
  import NoiseBar from '../design/NoiseBar.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Badge from '../design/Badge.svelte';
  import EqualNot from '@lucide/svelte/icons/equal-not';
  import Activity from '@lucide/svelte/icons/activity';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import Equal from '@lucide/svelte/icons/equal';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import Hourglass from '@lucide/svelte/icons/hourglass';
  import Mic from '@lucide/svelte/icons/mic';
  import MoveDownRight from '@lucide/svelte/icons/move-down-right';
  import MoveUpRight from '@lucide/svelte/icons/move-up-right';

  let {
    session,
    sessions,
  }: {
    session: Session;
    /** Every saved session, newest first. */
    sessions: Session[];
  } = $props();

  const oldest = $derived.by(() => {
    const l = [...sessions].reverse();
    return l.some((s) => s.id === session.id) ? l : [...l, session];
  });
  const vq = $derived(voiceQuality(oldest));
  const ROWS: { kind: VqKind; name: string }[] = [
    { kind: 'weight', name: 'Weight' },
    { kind: 'breath', name: 'Breathiness' },
  ];
  const at = (m: VqMeasure) =>
    m.points.find((p) => p.id === session.id) as VqPoint;

  const pct = (x: number, span: number) =>
    50 + Math.max(-1, Math.min(1, x / span)) * 50;
  // the shaded chance band around a plain reading: half-width as a share of the bar
  const BAND_W = { weight: 40, breath: 40 } as const;
  const v1 = (x: number) => x.toFixed(1);
  // the words and the icon at the end of a measure's name
  function said(p: VqPoint) {
    const verdict = verdictOf(p);
    if (verdict === 'higher')
      return { icon: MoveUpRight, text: 'Higher', out: true };
    if (verdict === 'lower')
      return { icon: MoveDownRight, text: 'Lower', out: true };
    if (verdict) return { icon: Equal, text: 'Within noise' };
    if (p.state === 'excluded' && !p.why)
      return { icon: EqualNot, text: 'Not compared' };
    if (p.state === 'quiet') return { icon: AudioLines, text: 'Not measured' };
    if (p.state === 'device') return { icon: Mic, text: 'Other mic' };
    if (p.state === 'f0')
      return { icon: AudioLines, text: 'Pitch out of range' };
    if (p.state === 'nobase')
      return {
        icon: Hourglass,
        text: `No baseline ${p.nOnSetup}/${BASELINE_N}`,
      };
    return { icon: Equal, text: 'Baseline' };
  }
</script>

<Card as="section" aria-labelledby="hv" data-testid="vq-card">
  <div class="vq">
    <CardHead icon={Activity} title="Weight and breathiness" id="hv" gap={0}>
      {#snippet end()}
        <Badge icon={FlaskConical}>Experimental</Badge>
      {/snippet}
    </CardHead>
    {#each ROWS as r (r.kind)}
      {@const m = vq[r.kind]}
      {@const p = at(m)}
      {@const id = `vq-${r.kind}`}
      {@const verdict = verdictOf(p)}
      <ChangeRow
        name={r.name}
        {id}
        said={{ ...said(p), testid: verdict ? `${id}-verdict` : undefined }}
        value={
          p.state === 'compared' && !p.inBaseline
            ? `${signedDb(p.change as number)} dB`
            : (p.state === 'excluded' && p.why) ||
                p.state === 'nobase' ||
                p.inBaseline
              ? `${v1(p.value as number)} dB`
              : undefined
        }
        data-testid={id}
        data-state={p.state}
      >
        {#if p.state === 'compared' && !p.inBaseline}
          {@const span = spanFor(m.bandDb, [p.change as number])}
          {@const d = p.change as number}
          <NoiseBar
            label="{r.name}: {signedDb(d)} decibels from your baseline, {p.out
              ? (d > 0 ? 'higher' : 'lower') + ', outside'
              : 'within'} the noise band of plus or minus {v1(m.bandDb)} decibels"
            band={[pct(-m.bandDb, span), pct(m.bandDb, span)]}
            at={pct(d, span)}
            inside={!p.out}
            zero
            {span}
          />
        {:else if p.state === 'excluded' && p.why}
          <span class="muted" data-testid="{id}-excluded"
            ><b>Not compared</b> · {REASON_TEXT[p.why]}</span
          >
        {:else if p.state === 'nobase'}
          {@const bandW = BAND_W[r.kind]}
          <NoiseBar
            label="{r.name}: {v1(p.value as number)} decibels, {limitText(r.kind, p.f0Hz)}"
            band={[50 - bandW, 50 + bandW]}
            at={50}
            inside
            data-testid="{id}-limit"
          />
        {/if}
      </ChangeRow>
    {/each}
  </div>
</Card>

<style>
  .vq {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
</style>
