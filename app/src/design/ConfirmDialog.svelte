<script lang="ts">
  // Yes or no: names the action on both buttons ("Delete session" / "Keep session"), never OK / Cancel.
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  let {
    open = $bindable(false),
    title,
    body,
    confirm,
    cancel,
    danger = true,
    onconfirm,
    testid,
  }: {
    open?: boolean;
    title: string;
    body: string;
    confirm: string;
    cancel: string;
    danger?: boolean;
    onconfirm: () => void;
    testid?: string;
  } = $props();
</script>

<Dialog bind:open {title} text={body} {cancel} {testid}>
  {#snippet actions()}
    <Button
      variant={danger ? 'danger' : 'primary'}
      onclick={onconfirm}
      data-testid={testid ? `${testid}-yes` : undefined}
      >{confirm}</Button
    >
  {/snippet}
</Dialog>
