<script lang="ts">
  import DayGrid from '../design/DayGrid.svelte';
  import { dateText } from '../lib/dates';
  import { calendar } from '../lib/progress';

  // The last 12 weeks, one column per week (Monday on top), a filled dot for each day with a session and an empty
  // ring for the others (shape, not only colour); the caption says the same in words.
  let {
    times,
    now = new Date(),
    nWeeks = 12,
    compact = false,
    open,
  }: {
    times: number[];
    now?: Date;
    nWeeks?: number;
    /** Home: caption above as "N sessions in M weeks", month names only at a month start, a ring on the latest day. */
    compact?: boolean;
    /** Progress: a day with a session is a button that opens it (the latest of that day). */
    open?: (time: number) => void;
  } = $props();
  const weeks = $derived(calendar(times, now, nWeeks));
  const latest = $derived(times.length ? new Date(Math.max(...times)) : null);
  const sameDay = (a: Date, b: Date | null) =>
    !!b && a.toDateString() === b.toDateString();
  const days = $derived(weeks.flat().filter((c) => c.n > 0).length);
  const count = $derived(weeks.flat().reduce((a, c) => a + c.n, 0));
  // the latest session of each day, for the day buttons
  const latestOf = $derived.by(() => {
    const m = new Map<string, number>();
    for (const t of times) {
      const k = new Date(t).toDateString();
      m.set(k, Math.max(m.get(k) ?? 0, t));
    }
    return m;
  });
  const short = (d: Date) => dateText(d, { weekday: true });
  const full = (d: Date) => dateText(d, { weekday: true, year: 'always' });
  // A month name above the first column and above each week that holds the 1st of a month.
  function monthLabel(wk: { date: Date }[], i: number) {
    const first = wk.find((x) => x.date.getDate() === 1);
    // the first column is named only when the next column does not start a month (the names would collide)
    const next = weeks[i + 1]?.some((x) => x.date.getDate() === 1);
    const c = first ?? (!compact && i === 0 && !next ? wk[0] : null);
    return c ? c.date.toLocaleDateString(undefined, { month: 'short' }) : '';
  }
</script>

<figure class="cal" class:first={compact} data-testid="calendar">
  <DayGrid
    label="Calendar of the last {nWeeks} weeks: {count} {count === 1
      ? 'session'
      : 'sessions'} on {days} {days === 1 ? 'day' : 'days'}."
    opens={!!open}
    roomy={!compact}
    months={weeks.map((wk, i) => monthLabel(wk, i))}
    weeks={
      weeks.map((wk) =>
        wk.map((c) => ({
          n: c.n,
          future: c.future,
          latest: sameDay(c.date, latest),
          ...(open && c.n > 0
            ? {
                label: `Open ${c.n > 1 ? 'latest ' : ''}session, ${short(c.date)}${c.n > 1 ? ` (${c.n} sessions that day)` : ''}`,
                tip: `${short(c.date)} · Open session`,
                onclick: () => open(latestOf.get(c.date.toDateString()) ?? 0),
              }
            : {
                title: `${full(c.date)}${c.n ? `: ${c.n} ${c.n === 1 ? 'session' : 'sessions'}` : ''}`,
              }),
        })),
      )
    }
  />
  <figcaption class="small muted" class:sr-only={!compact}>
    {#if compact}
      {count} {count === 1 ? 'session' : 'sessions'} in {nWeeks} weeks
    {:else}
      Last {nWeeks} weeks: {count} {count === 1 ? 'session' : 'sessions'} on
      {days} {days === 1 ? 'day' : 'days'}
    {/if}
  </figcaption>
</figure>

<style>
  .cal {
    margin: 0;
    display: grid;
    gap: var(--sp-2);
  }
  .first figcaption {
    order: -1;
  }
</style>
