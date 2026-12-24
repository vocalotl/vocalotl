<script lang="ts">
  import CardHead from '../design/CardHead.svelte';
  import Card from '../design/Card.svelte';
  import GroupMark from '../design/GroupMark.svelte';
  import { dateText } from '../lib/dates';
  import { resPct, fmtRes } from '../lib/resonance';
  import { listSessions, type Session } from '../lib/storage';
  import { sessionsRev, bumpSessions } from '../lib/sessionsStore.svelte';
  import {
    baselineF0,
    firstCounting,
    inRange,
    series,
    timeDomain,
    type RangeId,
  } from '../lib/progress';
  import { groupSpread } from '../lib/bands';
  import {
    PASSAGES,
    passageCounts,
    openingPassage,
    passageInfo,
    passageOf,
    type PassageId,
  } from '../lib/passages';
  import PassageMark from './PassageMark.svelte';
  import NcIcon from './NcIcon.svelte';
  import { reasonText } from '../lib/notcompared';
  import { excludedReason, REASON_TEXT } from '../lib/quality';
  import { goalState } from '../lib/goalStore.svelte';
  import { startAndLatest, targetBand } from '../lib/goal';
  import Target from '@lucide/svelte/icons/target';
  import type { Reference } from '../lib/reference';
  import { claimsFor, comparableDay, otherSetupIds } from '../lib/claims';
  import ClaimMark from './ClaimMark.svelte';
  import ClaimsHow from './ClaimsHow.svelte';
  import Empty from '../design/Empty.svelte';
  import Legend from '../design/Legend.svelte';
  import Mark from '../design/Mark.svelte';
  import PageHead from '../design/PageHead.svelte';
  import Segmented from '../design/Segmented.svelte';
  import ChartSpline from '@lucide/svelte/icons/chart-spline';
  import Button from '../design/Button.svelte';
  import MicIcon from '@lucide/svelte/icons/mic';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import Waves from '@lucide/svelte/icons/waves';
  import Calendar from '@lucide/svelte/icons/calendar';
  import History from './History.svelte';
  import Sparkline from './Sparkline.svelte';
  import TimeChart from './TimeChart.svelte';
  import CalendarStrip from './CalendarStrip.svelte';
  import VoiceQualityProgress from './VoiceQualityProgress.svelte';

  const NO_POINTS: never[] = [];
  const RANGES = [
    { id: '1m', label: '1M' },
    { id: '3m', label: '3M' },
    { id: 'all', label: 'All' },
  ];
  let {
    onopen,
    reference = null,
  }: {
    onopen: (s: Session) => void;
    /** The reference voices, for the typical female and male range at the right of each chart. */
    reference?: Reference | null;
  } = $props();
  let sessions = $state<Session[] | null>(null);
  // loads on mount and again whenever something changes the store (import, delete)
  $effect(() => {
    void sessionsRev.n;
    void listSessions().then(
      (l) => (sessions = l),
      () => (sessions = []),
    );
  });
  const refresh = bumpSessions;

  const goal = $derived(goalState.goal);
  const targets = $derived({
    pitch: targetBand(goal, 'f0'),
    scale: targetBand(goal, 'sc'),
  });
  let range = $state<RangeId>('3m');
  let selected = $state<string | null>(null);
  let origin = $state<'pitch' | 'scale' | null>(null);

  // One text at a time (docs/design/passages-review-1.md): the charts, trends and goal use the sessions of the chosen text;
  // the sessions of the others stay on the charts as faint squares, never joined. Starts on the text of your latest session.
  const allOldest = $derived(sessions ? [...sessions].reverse() : []);
  const counts = $derived(passageCounts(allOldest));
  const present = $derived(PASSAGES.filter((p) => counts[p.id] > 0));
  let picked = $state<PassageId | null>(null);
  const chosen = $derived<PassageId>(
    picked && counts[picked] > 0 ? picked : openingPassage(sessions ?? []),
  );
  const oldest = $derived(allOldest.filter((s) => passageOf(s) === chosen));
  const elsewhere = $derived(allOldest.filter((s) => passageOf(s) !== chosen));
  const ready = $derived(oldest.length >= 2);
  const visible = $derived(new Set(inRange(allOldest, range).map((s) => s.id)));
  const pitch = $derived(
    series(oldest, 'pitch').filter((p) => visible.has(p.id)),
  );
  const reson = $derived(
    series(oldest, 'scale').filter((p) => visible.has(p.id)),
  );
  const faintPitch = $derived(
    series(elsewhere, 'pitch').filter((p) => visible.has(p.id)),
  );
  const faintReson = $derived(
    series(elsewhere, 'scale').filter((p) => visible.has(p.id)),
  );
  const domain = $derived(
    timeDomain(
      reson.length
        ? [...reson, ...faintReson].map((p) => p.t)
        : [Date.now() - 30 * 864e5, Date.now()],
    ),
  );
  // Start: the goal's start session when it is a session of this text, else the first session of this text.
  const startSession = $derived(
    goal?.baseId ? startAndLatest(goal, [...oldest].reverse()).base : null,
  );
  const baseF0 = $derived(
    startSession && Number.isFinite(startSession.result.cues.f0MedianHz)
      ? startSession.result.cues.f0MedianHz
      : baselineF0(oldest),
  );
  // the start line of the resonance chart: the start session, or the first one whose resonance counts
  const baseScale = $derived(
    (startSession && !excludedReason(startSession.result, 'scale')
      ? startSession
      : firstCounting(oldest)
    )?.result.cues.scale ?? null,
  );
  const claims = $derived(
    ready
      ? claimsFor(startSession ?? oldest[0], oldest[oldest.length - 1])
      : null,
  );
  const sameSince = $derived(comparableDay(oldest));
  const other = $derived(otherSetupIds(oldest));
  const hasTarget = $derived(!!targets.pitch || !!targets.scale);
  const byId = $derived(new Map(oldest.map((s) => [s.id, s])));

  const dayStr = (t: number, year = false) =>
    dateText(
      t,
      year ? { year: 'always' } : { weekday: true, year: 'if-not-this-year' },
    );
  const since = $derived(
    allOldest.length
      ? dateText(allOldest[0].createdAt, { year: 'if-not-this-year' })
      : '',
  );
  const range2 = (lo: number, hi: number, d: number) =>
    `${lo.toFixed(d)}–${hi.toFixed(d)}`;
  function tipOf(id: string) {
    const s = byId.get(id);
    if (!s) return null;
    const c = s.result.cues;
    const items: { label: string; value: string; range: string }[] = [];
    if (Number.isFinite(c.f0MedianHz))
      items.push({
        label: 'Pitch',
        value: `${c.f0MedianHz.toFixed(0)} Hz`,
        range: c.f0MedianCi ? range2(c.f0MedianCi[0], c.f0MedianCi[1], 0) : '',
      });
    items.push({
      label: 'Resonance',
      value: fmtRes(c.scale),
      range: range2(resPct(c.scaleCi[0]), resPct(c.scaleCi[1]), 0),
    });
    const why = excludedReason(s.result, 'scale');
    return {
      when: `${dayStr(Date.parse(s.createdAt))} · ${s.source === 'file' ? 'from a file' : 'microphone'}${why ? ` · Not compared · ${REASON_TEXT[why]}` : ''}`,
      items,
    };
  }
  const openId = (id: string) => {
    const s = byId.get(id);
    if (s) onopen(s);
  };
  const openTime = (t: number) => {
    const s = oldest.find((x) => Date.parse(x.createdAt) === t);
    if (s) onopen(s);
  };
</script>

{#snippet picture()}
  <div class="ghostchart" aria-hidden="true">
    <Sparkline points={NO_POINTS} label="" />
  </div>
{/snippet}

{#if sessions !== null}
  <PageHead
    title="Progress"
    sub={
      sessions.length
        ? `${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'} since ${since}`
        : undefined
    }
    children={ready ? tools : undefined}
  />
  {#snippet tools()}
    <Segmented label="Time range" bind:value={range} options={RANGES} />
    <Button
      variant="secondary"
      icon={Target}
      href={goal ? '#/goal/edit' : '#/goal'}
      data-testid="set-target"
      >Goal</Button
    >
  {/snippet}
  {#if present.length > 1}
    <div
      class="pfilter"
      role="group"
      aria-label="Text"
      data-testid="passage-filter"
    >
      {#each present as p (p.id)}
        <button
          type="button"
          aria-pressed={p.id === chosen}
          onclick={() => (picked = p.id)}
          data-testid="filter-{p.id}"
        >
          <PassageMark id={p.id} size={24} />{p.name
          }<span class="c">{counts[p.id]}</span>
        </button>
      {/each}
    </div>
  {/if}
  {#if ready && claims}
    <div class="trends" class:one={!claims?.comparable} data-testid="trend">
      {#if claims && !claims.comparable}
        <Card class="tcard" data-testid="trend-nocomp">
          <NcIcon why={claims.why} from={chosen} to={chosen} size={44} />
          <div>
            <b>Not compared</b>
            <div class="sm muted">
              {reasonText(claims.why)
              }{sameSince ? `\u00a0· same mic since ${sameSince}` : ''}
            </div>
          </div>
        </Card>
      {:else if claims}
        {#each [claims.pitch, claims.scale] as c (c.kind)}
          <Card
            class="tcard"
            data-testid="trend-{c.kind === 'pitch' ? 'pitch' : 'scale'}"
          >
            <ClaimMark verdict={c.verdict} size={44} />
            <div>
              <b>{c.name}: {c.words}</b>
              {#if c.verdict !== 'missing'}
                <div class="sm muted">{c.nums}</div>
              {/if}
            </div>
          </Card>
        {/each}
      {/if}
    </div>
    <ClaimsHow />
    <div class="charts" data-testid="charts">
      <TimeChart
        kind="pitch"
        title="Pitch"
        icon={AudioLines}
        sub="Hz, median per session"
        unit="Hz"
        digits={0}
        pts={pitch}
        faint={faintPitch}
        {domain}
        baseline={baseF0}
        target={targets.pitch}
        female={groupSpread(reference, 'F', 'f0')}
        male={groupSpread(reference, 'M', 'f0')}
        {tipOf}
        {other}
        onopen={openId}
        bind:selected
        bind:origin
      />
      <TimeChart
        kind="scale"
        title="Resonance"
        icon={Waves}
        sub="% of the reference"
        unit="%"
        digits={2}
        pts={reson}
        faint={faintReson}
        {domain}
        baseline={baseScale}
        target={targets.scale}
        female={groupSpread(reference, 'F', 'scale')}
        male={groupSpread(reference, 'M', 'scale')}
        {tipOf}
        {other}
        onopen={openId}
        bind:selected
        bind:origin
      />
    </div>
    <Legend above={4} data-testid="legend">
      <li><Mark kind="session" />Session, 95% range</li>
      <li><Mark kind="start-line" />Start</li>
      {#if other.size}
        <li><Mark kind="other-mic" />Other mic</li>
      {/if}
      {#if faintReson.length || faintPitch.length}
        <li data-testid="legend-faint">
          <Mark kind="not-compared" />{
            [
              ...new Set(
                elsewhere.map((s) => passageInfo(s.passage).name),
              ),
            ].join(', ')
          }
          · not compared
        </li>
      {/if}
      {#if hasTarget}
        <li><Mark kind="target" />Target</li>
      {/if}
      {#if reference}
        <li>
          <GroupMark group="female" /><GroupMark group="male" />&nbsp;Typical
          female / male range
        </li>
      {/if}
    </Legend>
    <VoiceQualityProgress {oldest} />
  {:else if oldest.length === 1 && sessions.length > 0}
    <Empty
      icon={ChartSpline}
      name="chart-spline"
      iconSize={80}
      title="Make a new recording on another day to see a trend"
      text={
        sessions.length === 1
          ? 'You have one session so far. Charts appear after your second session.'
          : 'One session of this text so far. Charts appear after the second.'
      }
      {picture}
      data-testid="one-session"
    >
      <Button
        variant="secondary"
        icon={MicIcon}
        href="#/"
        data-testid="one-record"
        >New recording</Button
      >
    </Empty>
  {:else}
    <Empty
      icon={ChartSpline}
      name="chart-spline"
      title="No sessions yet."
      text="Record on two different days to see a trend. Your sessions will be listed here."
      {picture}
      data-testid="no-sessions"
    >
      <Button
        variant="secondary"
        icon={MicIcon}
        href="#/"
        data-testid="empty-record"
        >New recording</Button
      >
    </Empty>
  {/if}
  {#if sessions.length}
    <div class="lower">
      <Card as="section" aria-labelledby="cal-h">
        <CardHead icon={Calendar} title="Recording dates" id="cal-h" />
        <CalendarStrip
          times={sessions.map((s) => Date.parse(s.createdAt))}
          open={openTime}
        />
      </Card>
      <History {sessions} onchange={refresh} {selected} />
    </div>
  {/if}
{/if}

<style>
  /* The text control (docs/design/qa2-review-1.md, O5 option A): the texts you have sessions with as chips in a 2-column grid
     (mark, name, count); four texts are all visible at 390 px. */
  .pfilter {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--sp-2);
  }
  @media (min-width: 640px) {
    .pfilter {
      grid-template-columns: repeat(4, max-content);
    }
  }
  .pfilter button {
    display: inline-flex;
    align-items: center;
    justify-content: flex-start;
    gap: var(--sp-2);
    min-height: 44px;
    white-space: nowrap;
    padding: 0 var(--sp-3);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    cursor: pointer;
  }
  .pfilter button[aria-pressed="true"] {
    border: 2px solid var(--accent);
    background: var(--accent-soft);
    padding: 0 calc(var(--sp-3) - 1px);
  }
  .pfilter .c {
    font-variant-numeric: tabular-nums;
    color: var(--text-muted);
    font-weight: var(--fw-regular);
  }
  .trends {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--sp-4);
  }
  .trends.one {
    grid-template-columns: minmax(0, 1fr);
  }
  .trends > :global(.tcard) {
    display: flex;
    gap: var(--sp-3);
    align-items: flex-start;
  }
  .sm {
    font-size: var(--fs-sm);
  }
  .charts {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  .lower {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--sp-5);
    align-items: start;
  }
  .lower > :global(*) {
    min-width: 0;
  }
  .ghostchart {
    width: 100%;
    max-width: 18rem;
  }
  @media (max-width: 899px) {
    .trends,
    .lower {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 639px) {
    .trends > :global(.tcard) {
      padding: var(--sp-3);
    }
    .trends {
      gap: var(--sp-2);
    }
  }
</style>
