<script lang="ts">
  // The quiet status line on the result (design: docs/design/mockups/result-status.html): what was stored of this
  // session and where, with a red Delete while something is stored. Nothing stored: no button.
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Cloud from '@lucide/svelte/icons/cloud-check';
  import CloudUpload from '@lucide/svelte/icons/cloud-upload';
  import CloudOff from '@lucide/svelte/icons/cloud-off';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Button from '../design/Button.svelte';
  import Card from '../design/Card.svelte';
  import Line from '../design/Line.svelte';
  import type { TakeStatus } from '../lib/sessionsStore.svelte';
  import type { TakeSync } from '../lib/drive/store.svelte';

  let {
    status,
    place,
    ondelete,
    sync = null,
    onretry,
  }: {
    status: TakeStatus;
    /** The destination as written in a sentence ("this browser"). */
    place: string;
    ondelete: () => void;
    /** With a cloud destination: in the cloud, waiting to upload, or the upload failed (docs/design/mockups/result-status.html). */
    sync?: TakeSync | null;
    onretry?: () => void;
  } = $props();

  const text = $derived(
    status !== 'none' && sync === 'waiting'
      ? `Waiting to upload to ${place}.`
      : status !== 'none' && sync === 'failed'
        ? `Upload to ${place} failed.`
        : status === 'results'
          ? `Results saved to ${place}.`
          : status === 'both'
            ? `Recording and results saved to ${place}.`
            : status === 'recording'
              ? `Recording saved to ${place}.`
              : 'Nothing from this session is saved.',
  );
</script>

<Card
  as="section"
  pad="row"
  aria-label="Storage status"
  data-testid="storage-status"
  data-status={status}
  data-sync={sync ?? ''}
>
  <div class="statusline">
    <div class="t">
      <Line
        role="status"
        icon={
          status === 'none'
            ? EyeOff
            : sync === 'waiting'
              ? CloudUpload
              : sync === 'failed'
                ? CloudOff
                : sync === 'synced'
                  ? Cloud
                  : HardDrive
        }
        warn={status !== 'none' && (sync === 'waiting' || sync === 'failed')}
        >{text}</Line
      >
    </div>
    {#if status !== 'none' && sync === 'failed'}
      <Button
        variant="primary"
        icon={RefreshCw}
        onclick={onretry}
        data-testid="status-retry"
        >Retry</Button
      >
    {:else if status !== 'none'}
      <Button
        variant="danger-outline"
        aria-label="Delete this session"
        onclick={ondelete}
        data-testid="status-delete"
        >Delete</Button
      >
    {/if}
  </div>
</Card>

<style>
  .statusline {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    flex-wrap: wrap;
  }
  .t {
    flex: 1;
    min-width: 200px;
  }
</style>
