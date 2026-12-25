<script lang="ts">
  // The goal on Home: one line per part, from your start session to the latest. Mockup: docs/design/mockups/home-goal.html
  // (owner-approved 2026-12-18, fewer words). Verdicts come from `goalRows` (change.ts); Explore shows numbers only.
  import { dateText } from '../lib/dates';
  import Target from '@lucide/svelte/icons/target';
  import Compass from '@lucide/svelte/icons/compass';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import TrendingUp from '@lucide/svelte/icons/trending-up';
  import Activity from '@lucide/svelte/icons/activity';
  import Waves from '@lucide/svelte/icons/waves';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import Equal from '@lucide/svelte/icons/equal';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import EqualNot from '@lucide/svelte/icons/equal-not';
  import MoveUpRight from '@lucide/svelte/icons/move-up-right';
  import Mic from '@lucide/svelte/icons/mic';
  import { goalRows, PARTS, fmtPart, unitOf, type Goal } from '../lib/goal';
  import type { Session } from '../lib/storage';
  import Card from '../design/Card.svelte';
  import Badge from '../design/Badge.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Divided from '../design/Divided.svelte';
  import TextLink from '../design/TextLink.svelte';

  let {
    goal,
    base,
    now,
  }: { goal: Goal; base: Session | null; now: Session | null } = $props();
  const rows = $derived(goalRows(goal, base, now));
  const explore = $derived(!goal.obj);
  const ICON = {
    'audio-lines': AudioLines,
    'trending-up': TrendingUp,
    activity: Activity,
    waves: Waves,
  };
  const STATE = {
    'circle-check': CircleCheck,
    'arrow-up': ArrowUp,
    'arrow-down': ArrowDown,
    equal: Equal,
    'move-up-right': MoveUpRight,
    mic: Mic,
    'equal-not': EqualNot,
  };
  const date = $derived(
    base ? dateText(base.createdAt, { weekday: true }) : '',
  );
  const first = $derived(!!base && !!now && base.id === now.id);
  const objText = (o: (typeof rows)[number]['obj']) => {
    if (o === 'explore') return '';
    if (o.o === 'target') return '';
    return o.o === 'raise'
      ? 'Raise'
      : o.o === 'lower'
        ? 'Lower'
        : o.o === 'keep'
          ? 'Keep'
          : '';
  };
</script>

<Card as="section" aria-labelledby="gh" data-testid="goal-card">
  <div>
    <CardHead
      icon={explore ? Compass : Target}
      title={explore ? 'Exploring · no target' : `Your goal · ${goal.name}`}
      id="gh"
      gap={1}
    wrap={false}
    >
      {#snippet end()}
        <TextLink
          kind="onward"
          href={explore ? '#/goal' : '#/goal/edit'}
          data-testid="goal-edit-link"
          >{explore ? 'Set a goal' : 'Edit'}</TextLink
        >
      {/snippet}
    </CardHead>
    <div class="xs muted">
      {first ? 'Your start' : 'Since your start'} · {date}
    </div>
    <Divided role="list">
      {#each rows as r (r.part)}
        {@const m = PARTS[r.part]}
        {@const Ico = ICON[m.icon]}
        {@const u = unitOf(m)}
        <div class="g-row" role="listitem" data-testid="goal-row-{r.part}">
          <span class="ic muted"><Ico size={20} aria-hidden="true" /></span>
          <div class="what">
            <div class="num">{m.name}</div>
            {#if r.obj !== 'explore'}
              {#if r.obj.o === 'target'}
                <div style="margin-top: var(--sp-1)">
                  <Badge kind="accent" icon={Target}
                    >{fmtPart(m, r.obj.lo)}–{fmtPart(m, r.obj.hi)}</Badge
                  >
                </div>
              {:else if objText(r.obj)}
                <div style="margin-top: var(--sp-1)">
                  <Badge
                    icon={r.obj.o === 'raise'
                      ? ArrowUp
                      : r.obj.o === 'lower'
                        ? ArrowDown
                        : Equal}>{objText(r.obj)}</Badge
                  >
                </div>
              {/if}
            {/if}
          </div>
          <div class="v tnum">
            {#if r.now !== null}
              <b>
                {#if r.base !== null && !first}
                  {`${fmtPart(m, r.base)} → `}
                {/if}
                {fmtPart(m, r.now)}{u ? ' ' + u : ''}</b
              >
              {#if r.ci}
                <span class="sm muted"
                  >95% range
                  <span class="nw"
                    >{fmtPart(m, r.ci[0])}–{fmtPart(m, r.ci[1])}</span
                  ></span
                >
              {/if}
            {:else}
              <span class="sm muted">Not measured</span>
            {/if}
          </div>
          <div class="stc">
            {#if r.label}
              <Badge
                plain
                kind={r.tone === 'ok' ? 'ok' : 'neutral'}
                icon={r.icon === 'none' ? undefined : STATE[r.icon]}
                >{r.label}</Badge
              >
              {#if r.detail}
                <div class="xs muted">{r.detail}</div>
              {/if}
            {/if}
          </div>
        </div>
      {/each}
    </Divided>
  </div>
</Card>

<style>
  /* a range never breaks at its dash ("197– / 205") */
  .nw {
    white-space: nowrap;
  }
  /* home-goal.html: in the card the state sits under the numbers */
  .g-row {
    display: grid;
    grid-template-columns: 24px 7.5rem minmax(0, 1fr);
    gap: var(--sp-3);
    align-items: center;
    padding: var(--sp-3) 0;
  }
  .what {
    grid-row: span 2;
  }
  .v,
  .stc {
    grid-column: 3;
    min-width: 0;
  }
  .v .sm {
    display: block;
  }
  @media (max-width: 639px) {
    .g-row {
      grid-template-columns: 24px minmax(0, 1fr);
      row-gap: var(--sp-1);
    }
    .v,
    .stc {
      grid-column: 2;
    }
    .what {
      grid-row: auto;
    }
  }
</style>
