<script lang="ts">
  // The latest session on Home: pitch and resonance among the comparison voices, or against the goal when one is set. The
  // whole card opens the session.
  import { groupBands } from '../lib/bands';
  import { dateText } from '../lib/dates';
  import { describePitch, noteName } from '../lib/describe';
  import { partCi, type Goal, type PartId } from '../lib/goal';
  import type { Reference } from '../lib/reference';
  import {
    REASON_TEXT,
    resonanceOf,
    resonanceShownNotCompared,
  } from '../lib/quality';
  import { resPct } from '../lib/resonance';
  import type { Session } from '../lib/storage';
  import Badge from '../design/Badge.svelte';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import GroupMark from '../design/GroupMark.svelte';
  import ValuePill from '../design/ValuePill.svelte';
  import DistStrip from './DistStrip.svelte';
  import GoalStrip from './GoalStrip.svelte';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import History from '@lucide/svelte/icons/history';
  import Waves from '@lucide/svelte/icons/waves';

  let {
    session,
    goal,
    base,
    reference,
    onopen,
  }: {
    session: Session;
    goal: Goal | null;
    /** The start session of the goal, when it can be compared with this one. */
    base: Session | null;
    reference: Reference | null;
    onopen: (s: Session) => void;
  } = $props();
  // resonance the page rejects is drawn hollow, with its reason, and against neither a goal nor a start
  const left = $derived(resonanceShownNotCompared(session.result));
  const problems = $derived(
    session.result.flags.filter((f) => f.level === 'problem').length,
  );
</script>

<Card as="section" lift class="latest" aria-labelledby="lt">
  <div class="fill">
    <CardHead
      icon={History}
      title="Latest · {dateText(session.createdAt, { weekday: true })}"
      id="lt"
    >
      {#snippet end()}
        {#if problems}
          <Badge kind="warn"
            >{problems} {problems === 1 ? 'problem' : 'problems'} in
            checks</Badge
          >
        {:else}
          <Badge kind="ok">Checks fine</Badge>
        {/if}
        <ChevronRight class="muted" size={20} aria-hidden="true" />
      {/snippet}
    </CardHead>
    {#each [{ k: 'f0', t: 'Pitch', icon: AudioLines }, { k: 'scale', t: 'Resonance', icon: Waves }] as m (m.k)}
      {@const c = session.result.cues}
      {@const v = m.k === 'f0' ? c.f0MedianHz : c.scale}
      {@const ci = m.k === 'f0' ? (c.f0MedianCi ?? null) : c.scaleCi}
      {@const fmt = (n: number) => (m.k === 'f0' ? n.toFixed(0) : String(resPct(n)))}
      <div class="lrow">
        <div
          class="metric"
          data-testid={m.k === 'f0' ? 'home-pitch' : 'home-resonance'}
        >
          <h3 class="label"><m.icon size={14} aria-hidden="true" />{m.t}</h3>
          {#if Number.isFinite(v)}
            <div class="top">
              <span class="val num">{fmt(v)}</span>
              <span class="unit">{m.k === 'f0' ? 'Hz' : '%'}</span>
              {#if m.k === 'f0'}
                <ValuePill>{noteName(v)}</ValuePill>
              {/if}
            </div>
            {#if ci}
              <div class="xs muted">
                95% range {fmt(ci[0])}–{fmt(ci[1])}{m.k === 'f0' ? '' : ' %'}
              </div>
            {/if}
          {:else}
            <p class="miss">{describePitch(c).headline}</p>
          {/if}
        </div>
        {#if m.k === 'scale' && left}
          <div class="strip" data-testid="home-resonance-excluded">
            {#if goal}
              <GoalStrip
                part="sc"
                obj="explore"
                base={null}
                now={left.scale}
                ci={left.ci}
                hollow
              />
            {:else}
              <DistStrip
                metric="scale"
                {reference}
                value={left.scale}
                ci={left.ci}
                label={m.t}
                female={groupBands(reference, 'F', 'scale')}
                male={groupBands(reference, 'M', 'scale')}
                hollow
              />
            {/if}
            <div class="xs muted">
              <b>Not compared</b> · {REASON_TEXT[left.why]}
            </div>
          </div>
        {:else if Number.isFinite(v) && goal}
          {@const pid = (m.k === 'f0' ? 'f0' : 'sc') as PartId}
          {@const bv = base
            ? pid === 'f0'
              ? base.result.cues.f0MedianHz
              : resonanceOf(base.result).scale
            : null}
          <div class="strip" data-testid="goal-strip-{pid}">
            <GoalStrip
              part={pid}
              obj={goal.obj ? goal.obj[pid] : 'explore'}
              base={bv !== null && Number.isFinite(bv) ? bv : null}
              now={v}
              {ci}
              baseCi={base ? partCi(base.result, pid) : null}
              labels
            />
          </div>
        {:else if Number.isFinite(v)}
          <div class="strip">
            <DistStrip
              metric={m.k as 'f0' | 'scale'}
              {reference}
              value={v}
              {ci}
              label={m.t}
              female={groupBands(reference, 'F', m.k as 'f0' | 'scale')}
              male={groupBands(reference, 'M', m.k as 'f0' | 'scale')}
            />
          </div>
        {/if}
      </div>
    {/each}
    <div class="legend">
      {#if goal}
        <span><GroupMark group="you" />&nbsp;Now, 95% range</span>
        <span
          ><svg width="4" height="14" aria-hidden="true">
            <line
              x1="2"
              x2="2"
              y1="0"
              y2="14"
              stroke="currentColor"
              stroke-dasharray="3 2"
              stroke-width="1.5"
            /></svg
          >Start</span
        >
        {#if goal.obj &&
        (goal.obj.f0.o === 'target' || goal.obj.sc.o === 'target')}
          <span
            ><svg width="16" height="12" aria-hidden="true">
              <rect
                x="1"
                y="1"
                width="14"
                height="10"
                rx="2"
                fill="var(--accent-soft)"
                stroke="var(--accent-data)"
                stroke-width="1.5"
              /></svg
            >Target</span
          >
        {/if}
      {:else}
        <span><GroupMark group="female" />Female</span>
        <span><GroupMark group="male" />Male</span>
        <span><GroupMark group="you" />&nbsp;You</span>
      {/if}
      <span class="spacer"></span>
      <button
        type="button"
        class="open card-cover"
        onclick={() => onopen(session)}
        data-testid="open-latest"
      >
        Open session<ChevronRight size={14} aria-hidden="true" />
      </button>
    </div>
  </div>
</Card>

<style>
  .fill {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .xs {
    font-size: var(--fs-xs);
  }
  .spacer {
    flex: 1;
  }
  .lrow {
    display: grid;
    grid-template-columns: 170px 1fr;
    gap: var(--sp-4);
    align-items: center;
    padding: var(--sp-3) 0;
  }
  .lrow + .lrow {
    border-top: 1px solid var(--border);
  }
  .strip {
    min-width: 0;
  }
  .metric {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .label {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    margin: 0;
    font-family: var(--font-sans);
    font-weight: var(--fw-semibold);
    color: var(--text-muted);
    font-size: var(--fs-sm);
    text-transform: uppercase;
    letter-spacing: var(--tracking-label);
  }
  .top {
    display: flex;
    align-items: baseline;
    gap: var(--sp-2);
    flex-wrap: wrap;
  }
  .val {
    font-family: var(--font-display);
    font-size: var(--fs-3xl);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-none);
    letter-spacing: var(--tracking-metric);
  }
  .unit {
    font-size: var(--fs-lg);
    color: var(--text-muted);
    font-weight: var(--fw-medium);
  }
  .miss {
    margin: 0;
    font-weight: var(--fw-semibold);
  }
  .legend {
    display: flex;
    gap: var(--sp-4);
    flex-wrap: wrap;
    align-items: center;
    margin-top: auto;
    padding-top: var(--sp-4);
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  .legend > span {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
  }
  .open {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    min-height: var(--touch);
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--accent-link);
    cursor: pointer;
  }
  @media (max-width: 639px) {
    .lrow {
      grid-template-columns: 1fr;
      gap: var(--sp-1);
    }
  }
</style>
