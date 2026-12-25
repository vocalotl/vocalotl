<script lang="ts">
  import { sessionDay } from '../lib/dates';
  import { resPct, fmtRes } from '../lib/resonance';
  import { deleteAudio, deleteSession, type Session } from '../lib/storage';
  import { localPlayer } from '../lib/localplayer.svelte';
  import { downloadRecording } from '../lib/download';
  import { formatBytes } from '../lib/pcm';
  import ActionMenu, { type MenuAction } from '../design/ActionMenu.svelte';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Badge from '../design/Badge.svelte';
  import IconButton from '../design/IconButton.svelte';
  import Row from '../design/Row.svelte';
  import ConfirmDialog from '../design/ConfirmDialog.svelte';
  import List from '@lucide/svelte/icons/list';
  import Download from '@lucide/svelte/icons/download';
  import MicOff from '@lucide/svelte/icons/mic-off';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import FileAudio from '@lucide/svelte/icons/file-audio';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import PassageMark from '../design/PassageMark.svelte';
  import { passageInfo } from '../lib/passages';

  // The session list of the Progress page (design v3): one row per session, newest first. The whole row is one link to
  // that session's page (the `...` button sits above that link). Deleting asks first, in one shared dialog.
  let {
    sessions,
    onchange,
    selected = null,
  }: {
    /** Newest first. */
    sessions: Session[];
    /** Called after a delete so the page reloads its list. */
    onchange: () => void;
    /** The session the charts are pointing at: its row is washed like a hovered one. */
    selected?: string | null;
  } = $props();

  let pending = $state<{ kind: 'session' | 'recording'; s: Session } | null>(
    null,
  );
  let confirmOpen = $state(false);
  function ask(kind: 'session' | 'recording', s: Session) {
    pending = { kind, s };
    confirmOpen = true;
  }
  async function confirm() {
    const p = pending;
    if (!p) return;
    localPlayer.forget(p.s.id);
    if (p.kind === 'session') await deleteSession(p.s.id);
    else await deleteAudio(p.s.id);
    confirmOpen = false;
    onchange();
  }
  const day = (s: Session) => sessionDay(s.createdAt);
  const href = (s: Session) => `#/session/${encodeURIComponent(s.id)}`;
  const top = () => window.scrollTo({ top: 0 }); // the list was scrolled; the page starts at its top
  const actions = (s: Session): MenuAction[] => [
    {
      label: 'Open session',
      icon: ChevronRight,
      onselect: () => {
        top();
        location.hash = href(s);
      },
    },
    {
      label: 'Download recording (WAV)',
      icon: Download,
      disabled: !s.audio,
      onselect: () => void downloadRecording(s),
      testid: 'download-row',
    },
    ...(s.audio
      ? [
          {
            label: 'Delete recording only…',
            icon: MicOff,
            danger: true,
            separated: true,
            detail: { text: formatBytes(s.audio.bytes), testid: 'rec-size' },
            onselect: () => ask('recording', s),
            testid: 'delete-recording',
          },
        ]
      : []),
    {
      label: 'Delete session…',
      icon: Trash2,
      danger: true,
      separated: !s.audio,
      onselect: () => ask('session', s),
      testid: 'delete-session',
    },
  ];
</script>

<Card as="section" pad="list" aria-labelledby="sl">
  <div class="sess">
    <CardHead icon={List} title="Sessions" id="sl" />
    <ul class="list" data-testid="sessions">
      {#each sessions as s, i (s.id)}
        {#snippet mark()}
          <PassageMark
            id={s.passage}
            size={24}
            label={passageInfo(s.passage).name}
          />
        {/snippet}
        {#snippet words()}
          <b class="main-t">{day(s)}</b>
          <span>{s.source === 'file' ? 'from a file' : 'microphone'}</span>
        {/snippet}
        <Row
          as="li"
          picture={mark}
          {words}
          link={{
            href: href(s),
            onclick: top,
            testid: 'open-session',
            label: `Open session, ${day(s)} ${s.source === 'file' ? 'from a file' : 'microphone'}`,
          }}
          selected={s.id === selected}
          title="Open session"
          data-testid="session-row"
        >
          <Badge class="num"
            ><span class="sr-only">Pitch </span
            >{
              Number.isFinite(s.result.cues.f0MedianHz)
                ? s.result.cues.f0MedianHz.toFixed(0) + ' Hz'
                : 'No pitch'
            }</Badge
          >
          <Badge class="num"
            ><span class="sr-only">Resonance </span
            >{fmtRes(s.result.cues.scale)}</Badge
          >
          <span class="spacer"></span>
          {#if s.audio}
            <span
              class="muted ic"
              title="Recording saved"
              data-testid="has-recording"
            >
              <FileAudio size={16} aria-hidden="true" />
              <span class="sr-only">Recording saved</span>
            </span>
          {/if}
          {#if i === 0}
            <span class="wide"><Badge kind="accent">Latest</Badge></span>
          {/if}
          <span class="wide">
            <ActionMenu items={actions(s)}>
              {#snippet trigger({ props })}
                <IconButton
                  {...props}
                  icon={Ellipsis}
                  label="Actions for {day(s)}"
                  data-testid="row-menu"
                />
              {/snippet}
            </ActionMenu>
          </span>
        </Row>
      {/each}
    </ul>
  </div>
</Card>

<ConfirmDialog
  bind:open={confirmOpen}
  title={
    pending?.kind === 'session'
      ? 'Delete this session?'
      : 'Delete this recording?'
  }
  body={
    pending?.kind === 'session'
      ? `${pending ? day(pending.s) : ''}: its numbers${pending?.s.audio ? ' and its recording' : ''} are deleted from this browser. You cannot undo this.`
      : `The recording of ${pending ? day(pending.s) : ''} is deleted from this browser. Its numbers are kept, but the session cannot be measured again when the app is updated. You cannot undo this.`
  }
  confirm={pending?.kind === 'session' ? 'Delete session' : 'Delete recording'}
  cancel={pending?.kind === 'session' ? 'Keep session' : 'Keep recording'}
  onconfirm={() => void confirm()}
  testid="confirm-row"
/>

<style>
  .sess {
    position: relative;
  }
  .sess > :global(.card-head) {
    padding: var(--sp-2) var(--sp-3) 0;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    container-type: inline-size;
  }
  .list :global(.main-t) {
    white-space: nowrap;
  }
  .spacer {
    flex: 1;
  }
  .ic,
  .wide {
    display: inline-flex;
  }
  @media (max-width: 639px) {
    .wide {
      display: none;
    }
  }
</style>
