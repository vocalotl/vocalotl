<script lang="ts">
  // "Delete everything?" (design: docs/design/mockups/settings-delete.html): what will go, then a typed confirmation.
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import Cloud from '@lucide/svelte/icons/cloud';
  import Button from '../design/Button.svelte';
  import Dialog from '../design/Dialog.svelte';
  import Field from '../design/Field.svelte';

  let {
    open = $bindable(false),
    summary,
    cloudName = '',
    onconfirm,
  }: {
    open?: boolean;
    /** What is on this device, e.g. "7 sessions, 3 recordings". */
    summary: string;
    /** The cloud destination this browser is signed in to; its saved data is deleted too. Empty: none. */
    cloudName?: string;
    onconfirm: () => void;
  } = $props();
  let typed = $state('');
  $effect(() => {
    if (open) typed = '';
  });
  const ok = $derived(typed.trim() === 'DELETE');
</script>

<Dialog
  bind:open
  title="Delete everything?"
  icon={Trash2}
  text="This cannot be undone."
  cancel="Cancel"
  cancelVariant="secondary"
  testid="confirm-wipe"
>
  <ul class="facts">
    <li>
      <span class="fi"><HardDrive size={20} aria-hidden="true" /></span>
      <b>This device: {summary}</b>
    </li>
    {#if cloudName}
      <li>
        <span class="fi"><Cloud size={20} aria-hidden="true" /></span>
        <b>{cloudName}</b>
      </li>
    {/if}
  </ul>
  <Field
    id="confirm-type"
    label="Type DELETE to confirm"
    code
    bind:value={typed}
    autocomplete="off"
    data-testid="confirm-wipe-type"
  />
  {#snippet actions()}
    <Button
      variant="danger"
      icon={Trash2}
      disabled={!ok}
      onclick={onconfirm}
      data-testid="confirm-wipe-yes"
      >Delete everything</Button
    >
  {/snippet}
</Dialog>

<style>
  .facts {
    list-style: none;
    margin: var(--sp-3) 0 var(--sp-4);
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .facts li {
    display: flex;
    gap: var(--sp-3);
    align-items: center;
  }
  .fi {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: var(--r-md);
    background: var(--accent-soft);
    color: var(--accent-link);
    flex: none;
  }
</style>
