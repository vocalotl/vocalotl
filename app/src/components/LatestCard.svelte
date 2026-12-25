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
  import Button from '../design/Button.svelte';
  import Legend from '../design/Legend.svelte';
  import Mark from '../design/Mark.svelte';
  import Metric from '../design/Metric.svelte';
  import Divided from '../design/Divided.svelte';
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

<Card as="section" lift aria-labelledby="lt" data-testid="latest">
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
    <Divided>
      {#each [{ k: 'f0', t: 'Pitch', icon: AudioLines }, { k: 'scale', t: 'Resonance', icon: Waves }] as m (m.k)}
        {@const c = session.result.cues}
        {@const v = m.k === 'f0' ? c.f0MedianHz : c.scale}
        {@const ci = m.k === 'f0' ? (c.f0MedianCi ?? null) : c.scaleCi}
        {@const fmt = (n: number) =>
          m.k === 'f0' ? n.toFixed(0) : String(resPct(n))}
        <div class="lrow">
          <div data-testid={m.k === 'f0' ? 'home-pitch' : 'home-resonance'}>
            <Metric
              label={m.t}
              icon={m.icon}
              heading
              size="md"
              value={Number.isFinite(v) ? fmt(v) : undefined}
              unit={m.k === 'f0' ? 'Hz' : '%'}
              range={
                ci
                  ? `${fmt(ci[0])}–${fmt(ci[1])} ${m.k === 'f0' ? 'Hz' : '%'}`
                  : undefined
              }
              missing={{ headline: describePitch(c).headline }}
            >
              {#snippet after()}
                {#if m.k === 'f0'}
                  <Badge>{noteName(v)}</Badge>
                {/if}
              {/snippet}
            </Metric>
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
    </Divided>
    <div class="foot">
      <Legend size="xs">
        {#if goal}
          <li><Mark kind="you" />Now, 95% range</li>
          <li><Mark kind="start-bar" />Start</li>
          {#if goal.obj &&
          (goal.obj.f0.o === 'target' || goal.obj.sc.o === 'target')}
            <li><Mark kind="band" preset="goal" />Target</li>
          {/if}
        {:else}
          <li><Mark kind="female" />Female</li>
          <li><Mark kind="male" />Male</li>
          <li><Mark kind="you" />You</li>
        {/if}
      </Legend>
      <span class="spacer"></span>
      <Button
        variant="ghost"
        class="card-cover"
        onclick={() => onopen(session)}
        data-testid="open-latest"
      >
        Open session<ChevronRight size={16} aria-hidden="true" />
      </Button>
    </div>
  </div>
</Card>

<style>
  .fill {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .lrow {
    display: grid;
    grid-template-columns: 170px 1fr;
    gap: var(--sp-4);
    align-items: center;
    padding: var(--sp-3) 0;
  }
  .strip {
    min-width: 0;
  }
  .foot {
    display: flex;
    gap: var(--sp-4);
    flex-wrap: wrap;
    align-items: center;
    margin-top: auto;
    padding-top: var(--sp-4);
  }
  @media (max-width: 639px) {
    .lrow {
      grid-template-columns: 1fr;
      gap: var(--sp-1);
    }
  }
</style>
