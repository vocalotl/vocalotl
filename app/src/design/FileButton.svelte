<script lang="ts">
  // Takes a file that is already on the device. `link`: "Use a file", beside the record button. `button`: a button in a
  // row, which opens the file chooser.
  import Upload from '@lucide/svelte/icons/upload';
  import Button from './Button.svelte';
  let {
    onfile,
    look = 'link',
    label = 'Use a file',
    accept = 'audio/*',
    inputLabel,
    testid = 'file-input',
    buttonTestid,
  }: {
    onfile: (e: Event) => void;
    look?: 'link' | 'button';
    label?: string;
    accept?: string;
    /** The name of the hidden input of `button`. */
    inputLabel?: string;
    testid?: string;
    buttonTestid?: string;
  } = $props();
  let input: HTMLInputElement | undefined = $state();
</script>

{#if look === 'button'}
  <Button
    icon={Upload}
    onclick={() => input?.click()}
    data-testid={buttonTestid}
    >{label}</Button
  >
  <input
    bind:this={input}
    type="file"
    {accept}
    class="sr-only"
    tabindex="-1"
    aria-label={inputLabel ?? label}
    onchange={onfile}
    data-testid={testid}
  />
{:else}
  <label class="filelink">
    <Upload size={20} aria-hidden="true" />
    {label}
    <input
      type="file"
      {accept}
      class="sr-only"
      onchange={onfile}
      data-testid={testid}
    />
  </label>
{/if}

<style>
  .filelink {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2);
    min-height: var(--touch);
    padding: 0 var(--sp-3);
    border-radius: var(--r-md);
    color: var(--accent-link);
    font-weight: var(--fw-semibold);
    cursor: pointer;
    transition: background-color var(--dur-instant) var(--ease-standard);
  }
  .filelink:hover {
    background: var(--accent-soft);
  }
  .filelink:focus-within {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
</style>
