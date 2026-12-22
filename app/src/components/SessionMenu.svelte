<script lang="ts">
  // The `...` menu of a saved session: download its recording, delete the recording or the session.
  import { downloadRecording } from '../lib/download';
  import type { Session } from '../lib/storage';
  import ActionMenu, { type MenuAction } from '../design/ActionMenu.svelte';
  import RoundButton from '../design/RoundButton.svelte';
  import Download from '@lucide/svelte/icons/download';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import MicOff from '@lucide/svelte/icons/mic-off';
  import Trash2 from '@lucide/svelte/icons/trash-2';

  let {
    session,
    ondelete,
  }: {
    session: Session;
    ondelete: (what: 'session' | 'recording') => void;
  } = $props();

  const items = $derived<MenuAction[]>([
    {
      label: 'Download recording (WAV)',
      icon: Download,
      disabled: !session.audio,
      onselect: () => void downloadRecording(session),
      testid: 'download-recording',
    },
    {
      label: 'Delete recording only…',
      icon: MicOff,
      danger: true,
      separated: true,
      disabled: !session.audio,
      onselect: () => ondelete('recording'),
      testid: 'delete-recording-only',
    },
    {
      label: 'Delete session…',
      icon: Trash2,
      danger: true,
      onselect: () => ondelete('session'),
      testid: 'delete-this-session',
    },
  ]);
</script>

<ActionMenu {items} sideOffset={6}>
  {#snippet trigger({ props })}
    <RoundButton
      {...props}
      icon={Ellipsis}
      label="Session actions"
      plain
      data-testid="session-menu"
    />
  {/snippet}
</ActionMenu>
