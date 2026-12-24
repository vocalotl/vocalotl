<script lang="ts">
  // The details page of one saved session (`#/session/<id>`), and the result screen right after a recording (the same
  // page with the result header). Header, compare panel, player, pitch and resonance, map preview, nearest voices and the
  // recording checks; docs/design/mockups/session.html and result.html.
  import type { Reference } from '../lib/reference';
  import { dateText } from '../lib/dates';
  import { activeDestination } from '../lib/destination';
  import { describePitch, noteName } from '../lib/describe';
  import { syncNow } from '../lib/drive/destination';
  import { driveUi, takeSync, type TakeSync } from '../lib/drive/store.svelte';
  import { media } from '../lib/media.svelte';
  import {
    flagsNow,
    REASON_TEXT,
    resonanceOf,
    resonanceShownNotCompared,
  } from '../lib/quality';
  import { resPct } from '../lib/resonance';
  import { sessionsRev, type TakeStatus } from '../lib/sessionsStore.svelte';
  import { checkSummary, comparePair, placeOf } from '../lib/sessionview';
  import { storageSettings } from '../lib/settingsStore.svelte';
  import { listSessions, memoryAudio, type Session } from '../lib/storage';
  import Button from '../design/Button.svelte';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import ComparePanel from './ComparePanel.svelte';
  import HowMeasured from './HowMeasured.svelte';
  import MetricCard from './MetricCard.svelte';
  import NearVoices from './NearVoices.svelte';
  import PerceptionCard from './PerceptionCard.svelte';
  import RecordingChecks from './RecordingChecks.svelte';
  import SessionHeader from './SessionHeader.svelte';
  import SessionMapCard from './SessionMapCard.svelte';
  import StatusLine from './StatusLine.svelte';
  import VoiceQuality from './VoiceQuality.svelte';
  import Waveform from './Waveform.svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import EqualNot from '@lucide/svelte/icons/equal-not';
  import Mic from '@lucide/svelte/icons/mic';
  import MicOff from '@lucide/svelte/icons/mic-off';
  import Users from '@lucide/svelte/icons/users';
  import Waves from '@lucide/svelte/icons/waves';

  let {
    id,
    reference,
    fresh = false,
    note = '',
    transient,
    status = 'none',
    place = 'this browser',
    ondelete,
    onnew,
  }: {
    id: string;
    reference: Reference | null;
    /** The page is the result of the recording that just ended. */
    fresh?: boolean;
    /** What could not be stored after a recording, if anything. */
    note?: string;
    /** A session that could not be stored (private mode): shown, but with no list, navigation or menu. */
    transient?: Session;
    /** The result of the recording that just ended: what is stored of it (the status line under the player). */
    status?: TakeStatus;
    /** The destination as written in a sentence. */
    place?: string;
    /** Delete pressed on the status line (the page then shows the session from memory until the delete is carried out). */
    ondelete?: (s: Session) => void;
    onnew: () => void;
  } = $props();

  // With a cloud destination the status line also says whether the take is in the cloud yet.
  let cloudSync = $state<TakeSync | null>(null);
  $effect(() => {
    void [driveUi.pending, driveUi.lastSyncAt, driveUi.error, driveUi.signedIn];
    const sid = id;
    if (!fresh || activeDestination(storageSettings).kind !== 'cloud') {
      cloudSync = null;
      return;
    }
    void takeSync(sid).then((v) => {
      if (sid === id) cloudSync = v;
    });
  });

  let sessions = $state<Session[] | null>(null); // newest first
  $effect(() => {
    void sessionsRev.n;
    void listSessions().then(
      (l) => (sessions = l),
      () => (sessions = []),
    );
  });
  const at = $derived(sessions && !transient ? placeOf(sessions, id) : null);
  const session = $derived(transient ?? at?.session ?? null);
  const cues = $derived(session?.result.cues);
  const checks = $derived(session ? checkSummary(session) : null);
  // a recording problem that rejects resonance: nothing places or ranks by it; its own card shows it hollow
  const res = $derived(session ? resonanceOf(session.result) : null);
  const scaleWhy = $derived(res?.why ?? null);
  const hollow = $derived(
    session ? resonanceShownNotCompared(session.result) : null,
  );

  // The latest session is always compared with the one before it; an earlier one can close its comparison.
  const pair = $derived(at ? comparePair(at) : null);
  const canClose = $derived(!!pair && at?.session !== at?.latest);
  let cmpOpen = $state(true);

  let checksOpen = $state(false);
  let checksPanel: RecordingChecks | undefined = $state();
</script>

{#if sessions === null && !transient}
  <p class="muted" role="status">Loading…</p>
{:else if !session || !cues || !checks}
  <div class="stack" data-testid="session-missing">
    <h1>This session was not found</h1>
    <p class="muted">
      It may have been deleted, or it was saved in a different browser.
    </p>
    <div class="row">
      <Button variant="secondary" icon={ArrowLeft} href="#/progress"
        >Back to Progress</Button
      >
    </div>
  </div>
{:else}
  <div class="page-session" data-testid="session-page">
    <SessionHeader
      {session}
      place={at}
      {fresh}
      {checks}
      {checksOpen}
      onchecks={() => void checksPanel?.toggle()}
      compareOpen={canClose ? cmpOpen : undefined}
      oncompare={() => (cmpOpen = !cmpOpen)}
      {onnew}
    />

    {#if note}
      <p class="small muted" role="status" data-testid="saved-note">{note}</p>
    {/if}

    {#if pair && (cmpOpen || !canClose)}
      <ComparePanel {pair} />
    {/if}

    {#if session.audio || memoryAudio.has(session.id)}
      <Waveform
        id={session.id}
        where={
          fresh && status !== 'both' && status !== 'recording'
            ? 'temporary copy'
            : undefined
        }
      />
    {:else if transient}
      <!-- nothing is stored and the recording was not kept in memory: no player -->
    {:else}
      <Card as="section" class="noaudio" data-testid="no-recording">
        <span class="i"><MicOff size={20} aria-hidden="true" /></span>
        <span
          ><b>No recording saved.</b>
          <span class="muted"
            >The recording was deleted. The results below are still saved.</span
          ></span
        >
      </Card>
    {/if}

    {#if fresh}
      <StatusLine
        {status}
        {place}
        sync={cloudSync}
        onretry={() => void syncNow({ interactive: true })}
        ondelete={() => session && ondelete?.(session)}
      />
    {/if}

    <div class="grid2">
      <MetricCard
        metric="f0"
        name="Pitch"
        icon={AudioLines}
        unit="Hz"
        format={(v) => v.toFixed(0)}
        value={cues.f0MedianHz}
        ci={cues.f0MedianCi}
        p90={cues.f0P90Hz}
        noteName={noteName(cues.f0MedianHz)}
        missing={describePitch(cues)}
        {reference}
        data-testid="pitch"
      />
      <MetricCard
        metric="scale"
        name="Resonance"
        icon={Waves}
        unit="%"
        format={(v) => String(resPct(v))}
        value={hollow?.scale ?? cues.scale}
        ci={hollow?.ci ?? cues.scaleCi}
        compared={!hollow}
        {reference}
        data-testid="resonance"
      >
        {#if scaleWhy}
          <div class="ncline" data-testid="resonance-excluded">
            <EqualNot size={16} aria-hidden="true" /><b>Not compared</b> ·
            {REASON_TEXT[scaleWhy]}
          </div>
        {/if}
      </MetricCard>
    </div>

    <PerceptionCard {session} {onnew} />

    {#if sessions}
      <VoiceQuality {session} {sessions} />
    {/if}

    <div class="grid2">
      <SessionMapCard
        title={fresh ? 'Where you are' : 'Where this session is'}
        href={transient ? '#/map' : `#/map?session=${session.id}`}
        {reference}
        user={{
          f0: cues.f0MedianHz,
          scale: res!.scale,
          f0Ci: cues.f0MedianCi,
          ci: res!.ci ?? [NaN, NaN],
          why: scaleWhy,
        }}
        youLabel={fresh ? 'You' : dateText(session.createdAt)}
      />
      {#if reference && Number.isFinite(cues.f0MedianHz)}
        <NearVoices
          {reference}
          f0={cues.f0MedianHz}
          scale={res!.scale}
          why={scaleWhy}
          sessionId={session.id}
          title={fresh ? 'Voices near you' : 'Voices near this session'}
        />
      {:else}
        <Card as="section">
          <CardHead
            icon={Users}
            title={fresh ? 'Voices near you' : 'Voices near this session'}
          />
          <p class="muted">
            Voices near yours cannot be shown because your pitch was not
            measured.
          </p>
        </Card>
      {/if}
    </div>

    <RecordingChecks
      bind:this={checksPanel}
      bind:open={checksOpen}
      {checks}
      flags={flagsNow(session.result.flags, session.result.checks.findings)}
    />

    <HowMeasured voices={reference?.n ?? 0} passage={session.result.passage} />

    {#if media.compact && !fresh && !transient}
      <Button
        variant="secondary"
        size="lg"
        icon={ArrowLeft}
        href="#/progress"
        data-testid="back-progress"
        >Back to Progress</Button
      >
    {/if}
    {#if media.compact && fresh}
      <Button
        variant="secondary"
        size="lg"
        icon={Mic}
        onclick={onnew}
        title="Start a new session; this one stays saved"
        data-testid="new-recording"
        >New recording</Button
      >
    {/if}
  </div>
{/if}

<style>
  .ncline {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    color: var(--text-muted);
    font-size: var(--fs-sm);
  }
  .ncline b {
    color: var(--text);
  }
  .page-session {
    display: flex;
    flex-direction: column;
    gap: var(--sp-6);
  }
  .small {
    font-size: var(--fs-sm);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    flex-wrap: wrap;
  }
  .page-session > :global(.noaudio) {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-3) var(--sp-5);
    font-size: var(--fs-sm);
  }
  .i {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: var(--r-full);
    background: var(--surface-2);
    color: var(--text-muted);
    flex: none;
  }
  .grid2 {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--sp-5);
    align-items: stretch;
  }
  @media (max-width: 899px) {
    .grid2 {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
