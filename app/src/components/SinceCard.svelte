<script lang="ts">
  // Home without a goal, from the second session on: what changed between the first comparable session and the latest. The
  // whole card opens Progress; the goal row under it opens the goal.
  import { claimsFor } from '../lib/claims';
  import { dateText } from '../lib/dates';
  import { reasonText } from '../lib/notcompared';
  import { passageOf } from '../lib/passages';
  import type { Session } from '../lib/storage';
  import { pitchPoints, type HomeSummary } from '../lib/summary';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import CalendarStrip from './CalendarStrip.svelte';
  import ClaimMark from './ClaimMark.svelte';
  import GoalRow from './GoalRow.svelte';
  import NcIcon from './NcIcon.svelte';
  import Sparkline from './Sparkline.svelte';
  import ChartSpline from '@lucide/svelte/icons/chart-spline';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';

  let {
    sum,
    sessions,
    goalRow = false,
  }: { sum: HomeSummary; sessions: Session[]; goalRow?: boolean } = $props();
  const claims = $derived(sum.change ? claimsFor(sum.first, sum.latest) : null);
  const pitch = $derived(pitchPoints(sessions));
  const times = $derived(sessions.map((s) => Date.parse(s.createdAt)));
</script>

<Card as="section" lift aria-labelledby="ch" data-testid="change">
  <CardHead
    icon={ChartSpline}
    title="Since you started · {dateText(sum.first.createdAt)}"
    id="ch"
  >
    {#snippet end()}
      <a class="card-cover" href="#/progress" aria-label="Open Progress"></a>
      <ChevronRight class="muted" size={20} aria-hidden="true" />
    {/snippet}
  </CardHead>
  <div class="col">
    {#if claims && !claims.comparable}
      <div class="trend" data-testid="change-nocomp">
        <NcIcon
          why={claims.why}
          from={passageOf(sum.first)}
          to={passageOf(sum.latest)}
        />
        <div class="grow">
          <b>Not compared</b>
          <div class="small muted">{reasonText(claims.why)}</div>
        </div>
      </div>
    {:else if claims}
      {#each [claims.pitch, claims.scale] as c (c.kind)}
        <div
          class="trend"
          data-testid={c.kind === 'pitch' ? 'change-pitch' : 'change-scale'}
        >
          <ClaimMark verdict={c.verdict} />
          <div class="grow">
            <b>{c.name}: {c.words}</b>
            {#if c.verdict !== 'missing'}
              <div class="small muted">{c.nums}</div>
            {/if}
          </div>
          <div class="sp">
            {#if c.kind === 'pitch'}
              <Sparkline
                testid="sparkline-pitch"
                showBand={false}
                points={pitch}
                label="Pitch over {pitch.length} sessions, latest {sum.latest.result.cues.f0MedianHz.toFixed(0)} Hz"
              />
            {:else}
              <Sparkline
                showBand={false}
                points={sum.points}
                label="Resonance over {sum.points.length} {sum.points.length === 1 ? 'session' : 'sessions'}{sum.points.length ? `, latest ${sum.points[sum.points.length - 1].v.toFixed(2)}` : ''}"
              />
            {/if}
          </div>
        </div>
      {/each}
    {/if}
    <CalendarStrip {times} nWeeks={9} compact />
  </div>
  {#if goalRow}
    <GoalRow />
  {/if}
</Card>

<style>
  .grow {
    flex: 1;
    min-width: 0;
  }
  .small {
    font-size: var(--fs-sm);
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding-bottom: var(--sp-4);
  }
  .trend {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
  }
  .trend b {
    display: block;
  }
  .sp {
    width: 140px;
    flex: none;
  }
  @media (max-width: 639px) {
    .sp {
      width: 84px;
    }
  }
</style>
