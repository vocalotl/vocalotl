<script lang="ts">
  // Asks before a session or only its recording is deleted, then deletes it. `ask` opens the dialog.
  import { dateText } from '../lib/dates';
  import { localPlayer } from '../lib/localplayer.svelte';
  import { bumpSessions } from '../lib/sessionsStore.svelte';
  import { deleteAudio, deleteSession, type Session } from '../lib/storage';
  import ConfirmDialog from '../design/ConfirmDialog.svelte';

  let { session }: { session: Session } = $props();

  let what = $state<'session' | 'recording'>('session');
  let open = $state(false);
  export function ask(w: 'session' | 'recording') {
    what = w;
    open = true;
  }
  async function remove() {
    localPlayer.forget(session.id);
    open = false;
    if (what === 'session') {
      await deleteSession(session.id);
      bumpSessions();
      location.hash = '#/progress';
    } else {
      await deleteAudio(session.id);
      bumpSessions();
    }
  }
  const day = $derived(
    dateText(session.createdAt, { weekday: true, year: 'always' }),
  );
</script>

<ConfirmDialog
  bind:open
  title={what === 'session' ? 'Delete this session?' : 'Delete this recording?'}
  body={
    what === 'session'
      ? `${day}: its numbers${session.audio ? ' and its recording' : ''} are deleted from this browser. You cannot undo this.`
      : `The recording of ${day} is deleted from this browser. Its numbers are kept, but the session cannot be measured again when the app is updated. You cannot undo this.`
  }
  confirm={what === 'session' ? 'Delete session' : 'Delete recording'}
  cancel={what === 'session' ? 'Keep session' : 'Keep recording'}
  onconfirm={remove}
  testid="confirm-session-delete"
/>
