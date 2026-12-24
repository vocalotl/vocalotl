<script lang="ts">
  // The top of a session page: when it was recorded and which text, the way back and to the neighbouring sessions, and the
  // chips that open the recording checks and the comparison. Of a result just recorded (`fresh`) or one that could not be
  // saved (no `place`) there is no list to move in, and no menu.
  import { sessionDay, timeOfDay } from '../lib/dates';
  import { media } from '../lib/media.svelte';
  import { passageInfo } from '../lib/passages';
  import type { CheckSummary, SessionPlace } from '../lib/sessionview';
  import type { Session } from '../lib/storage';
  import Button from '../design/Button.svelte';
  import DisclosureChip from '../design/DisclosureChip.svelte';
  import PassageMark from './PassageMark.svelte';
  import SessionDelete from './SessionDelete.svelte';
  import SessionMenu from './SessionMenu.svelte';
  import SessionNav from './SessionNav.svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Mic from '@lucide/svelte/icons/mic';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

  let {
    session,
    place,
    fresh,
    checks,
    checksOpen,
    onchecks,
    compareOpen,
    oncompare,
    onnew,
  }: {
    session: Session;
    /** Where the session is in the saved list. */
    place: SessionPlace | null;
    fresh: boolean;
    checks: CheckSummary;
    checksOpen: boolean;
    onchecks: () => void;
    /** Undefined: there is no comparison to open. */
    compareOpen?: boolean;
    oncompare: () => void;
    onnew: () => void;
  } = $props();
  const saved = $derived(fresh ? null : place);
  const source = $derived(
    session.source === 'file' ? 'From a file' : 'Microphone',
  );
  let dialog: SessionDelete | undefined = $state();
</script>

{#if media.compact && saved}
  <div class="toprow">
    <a class="back" href="#/progress"
      ><ChevronLeft size={18} aria-hidden="true" />Progress</a
    >
    <div class="topacts">
      <SessionNav older={saved.older} newer={saved.newer} />
      <SessionMenu {session} ondelete={(w) => dialog?.ask(w)} />
    </div>
  </div>
{/if}
<div class="pagehead">
  <div class="phead1">
    <div>
      {#if fresh}
        <div class="sub row">
          <span
            >{sessionDay(session.createdAt)} · {timeOfDay(session.createdAt)} ·
            {source}</span
          >
        </div>
        <h1 data-testid="session-title">Your result today</h1>
      {:else}
        <div class="sub">
          {#if saved}
            Session {saved.ordinal} of {saved.total} ·
            {timeOfDay(session.createdAt)} · {source}
          {:else}
            {timeOfDay(session.createdAt)} · {source}
          {/if}
        </div>
        <h1 data-testid="session-title">{sessionDay(session.createdAt)}</h1>
      {/if}
      <span class="ptag" data-testid="session-passage"
        ><PassageMark id={session.passage} size={24} />{
          passageInfo(session.passage).name
        }</span
      >
    </div>
    {#if !media.compact && saved}
      <SessionNav older={saved.older} newer={saved.newer} />
    {/if}
  </div>
  <span class="spacer"></span>
  <div class="right">
    <div class="acts">
      <DisclosureChip
        open={checksOpen}
        controls="checks-panel"
        tone={checks.attention ? 'warn' : 'ok'}
        data-testid="checks-chip"
        onclick={onchecks}
      >
        {#if checks.attention}
          <span class="mark warn"
            ><TriangleAlert size={16} aria-hidden="true"
          /></span>
        {:else}
          <span class="mark ok"
            ><CircleCheck size={16} aria-hidden="true"
          /></span>
        {/if}
        {checks.fine} of {checks.tiles.length}
        {media.compact ? '' : 'checks '}fine
        <span class="mark muted"
          ><ChevronDown size={16} aria-hidden="true"
        /></span>
      </DisclosureChip>
      {#if compareOpen !== undefined}
        <DisclosureChip
          open={compareOpen}
          controls="cmp"
          tone="accent"
          onclick={oncompare}
          data-testid="compare-chip"
        >
          <ArrowLeftRight size={16} aria-hidden="true" />Compare with latest
        </DisclosureChip>
      {/if}
    </div>
    {#if !media.compact && fresh}
      <Button
        variant="secondary"
        icon={Mic}
        onclick={onnew}
        title="Start a new session; this one stays saved"
        data-testid="new-recording"
        >New recording</Button
      >
    {:else if !media.compact && saved}
      <!-- Back and the menu wrap together: the menu never sits alone on a line (768 px). -->
      <div class="endacts">
        <Button
          variant="secondary"
          icon={ArrowLeft}
          href="#/progress"
          data-testid="back-progress"
          >Back to Progress</Button
        >
        <SessionMenu {session} ondelete={(w) => dialog?.ask(w)} />
      </div>
    {/if}
  </div>
</div>

{#if saved}
  <!-- outside the two layouts, so that turning the phone does not close it -->
  <SessionDelete bind:this={dialog} {session} />
{/if}

<style>
  .spacer {
    flex: 1;
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    flex-wrap: wrap;
  }
  .pagehead {
    display: flex;
    align-items: flex-end;
    gap: var(--sp-4);
    flex-wrap: wrap;
  }
  .pagehead h1 {
    display: block;
    margin: 0;
    font-size: var(--fs-2xl);
  }
  .sub {
    color: var(--text-muted);
    font-size: var(--fs-sm);
  }
  .ptag {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    height: 32px;
    margin-top: var(--sp-2);
    padding: 0 var(--sp-3) 0 var(--sp-1);
    border-radius: var(--r-full);
    background: var(--surface-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .phead1 {
    display: flex;
    align-items: flex-end;
    gap: var(--sp-4);
  }
  .right {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-4);
    margin-left: auto;
  }
  .acts {
    display: flex;
    gap: var(--sp-2);
    flex-wrap: wrap;
  }
  .endacts {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
  }
  .toprow {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1);
  }
  .topacts {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
    margin-left: auto;
  }
  .back {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    min-height: var(--touch);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-decoration: none;
  }
  .back:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
  .mark {
    display: contents;
  }
  .ok {
    color: var(--ok);
  }
  .warn {
    color: var(--warn);
  }
  @media (max-width: 639px) {
    .pagehead {
      gap: var(--sp-3);
    }
    .pagehead > .spacer {
      display: none;
    }
    .right {
      margin-left: 0;
      width: 100%;
      justify-content: flex-start;
    }
    .phead1 {
      width: 100%;
    }
    .phead1 > div {
      flex: 1;
    }
  }
</style>
