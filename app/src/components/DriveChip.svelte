<script lang="ts">
  // "Tap to sync": shown only when Drive is linked and this page holds no token (after a reload, or when it lapsed). The tap is
  // the click Google's pop-up needs; it signs in and syncs. Nothing opens without it.
  import CloudUpload from '@lucide/svelte/icons/cloud-upload';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Button from '../design/Button.svelte';
  import { driveUi, needsTap } from '../lib/drive/store.svelte';
  import { tapSync } from '../lib/drive/destination';
  let busy = $state(false);
  async function tap() {
    busy = true;
    try {
      await tapSync();
    } finally {
      busy = false;
    }
  }
</script>

{#if needsTap() || busy}
  <div class="row">
    <Button
      variant="tonal"
      icon={busy ? LoaderCircle : CloudUpload}
      onclick={tap}
      disabled={busy || driveUi.busy}
      data-testid="tap-sync"
      >{busy ? 'Syncing' : 'Tap to sync'}</Button
    >
  </div>
{/if}

<style>
  .row {
    display: flex;
    justify-content: flex-end;
  }
</style>
