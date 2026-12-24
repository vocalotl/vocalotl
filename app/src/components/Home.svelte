<script lang="ts">
  // Home: before the first session an introduction; after that the way to record again, the latest session, and the goal or
  // the change since the start.
  import { agoText, dateText } from '../lib/dates';
  import { comparableStart } from '../lib/goal';
  import { goalState } from '../lib/goalStore.svelte';
  import type { Reference } from '../lib/reference';
  import { sessionsRev } from '../lib/sessionsStore.svelte';
  import { listSessions, type Session } from '../lib/storage';
  import { summarize } from '../lib/summary';
  import Button from '../design/Button.svelte';
  import Card from '../design/Card.svelte';
  import IconBadge from '../design/IconBadge.svelte';
  import FileButton from '../design/FileButton.svelte';
  import GoalCard from './GoalCard.svelte';
  import HomeFirst from './HomeFirst.svelte';
  import LatestCard from './LatestCard.svelte';
  import SinceCard from './SinceCard.svelte';
  import StartCard from './StartCard.svelte';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import MicIcon from '@lucide/svelte/icons/mic';

  let {
    reference,
    onrecord,
    onfile,
    onopen,
    opening = false,
  }: {
    reference: Reference | null;
    onrecord: () => void;
    onfile: (e: Event) => void;
    onopen: (s: Session) => void;
    /** The microphone is being opened. */
    opening?: boolean;
  } = $props();

  let sessions = $state<Session[] | null>(null);
  $effect(() => {
    void sessionsRev.n;
    void listSessions().then(
      (l) => (sessions = l),
      () => (sessions = []),
    );
  });
  const sum = $derived(sessions ? summarize(sessions) : null);
  const goal = $derived(goalState.goal);
  const span = $derived(comparableStart(goal, sessions ?? []));
  const now = new Date();
</script>

{#if sessions === null}
  <div class="loading">
    <IconBadge icon={AudioLines} name="audio-lines" pulse size={96} />
  </div>
{:else if !sum}
  <div class="page-home">
    <HomeFirst {reference} {onrecord} {onfile} {opening} />
  </div>
{:else}
  <div class="page-home">
    <Card as="section" class="today" aria-labelledby="home-dash-h">
      <div class="grow">
        <div class="small muted">
          {dateText(now, { weekday: true })} · last session
          {agoText(sum.latest.createdAt, now)}
        </div>
        <h1 id="home-dash-h">Record today’s session</h1>
        <p class="muted">
          It takes about a minute. For the best comparison, use the same
          passage, the same room and the same microphone each time.
        </p>
      </div>
      <div class="acts">
        <Button
          variant="secondary"
          size="lg"
          icon={MicIcon}
          onclick={onrecord}
          busy={opening}
          title="Start a new session; this one stays saved"
          data-testid="start-mic"
          >New recording</Button
        >
        <FileButton {onfile} />
      </div>
    </Card>

    <div class="grid2">
      <LatestCard
        session={sum.latest}
        {goal}
        base={span.base}
        {reference}
        {onopen}
      />
      {#if goal}
        <GoalCard {goal} base={span.base} now={span.now} />
      {:else if sessions.length > 1}
        <SinceCard {sum} {sessions} goalRow />
      {:else}
        <StartCard first={sum.first} />
      {/if}
    </div>

    <a class="live" href="#/live" data-testid="home-live">
      <AudioLines size={20} aria-hidden="true" />
      <div>
        <b>Live</b>
        <div class="small muted">Your pitch as you speak</div>
      </div>
    </a>
  </div>
{/if}

<style>
  .page-home {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--sp-5);
  }
  .loading {
    display: grid;
    place-items: center;
    padding: var(--sp-16) 0;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .small {
    font-size: var(--fs-sm);
  }
  .live {
    display: flex;
    gap: var(--sp-3);
    align-items: center;
    padding: var(--sp-4) var(--sp-5);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    color: var(--text-muted);
    text-decoration: none;
  }
  .live:hover {
    background: var(--surface-2);
  }
  .live:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }
  .live b {
    color: var(--text);
  }
  .page-home > :global(.today) {
    display: flex;
    align-items: center;
    gap: var(--sp-6);
    padding: var(--sp-6) var(--sp-8);
    background: color-mix(in srgb, var(--accent-soft) 55%, var(--surface));
  }
  h1 {
    display: block;
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-2xl);
  }
  .grow p {
    margin: 0;
  }
  .acts {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--sp-2);
  }
  .grid2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--sp-5);
    align-items: stretch;
  }
  @media (max-width: 899px) {
    .grid2 {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 639px) {
    .page-home > :global(.today) {
      flex-direction: column;
      align-items: stretch;
      padding: var(--sp-5);
    }
  }
</style>
