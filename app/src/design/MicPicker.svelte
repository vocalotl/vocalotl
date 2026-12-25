<script lang="ts">
  // The microphone in use, top right of focus mode; a menu to choose another input (earbuds, a phone, an external mic).
  // Disabled while a take is running. Labels come from the browser after the microphone permission.
  import ActionMenu from './ActionMenu.svelte';
  import Mic from '@lucide/svelte/icons/mic';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { shortMicLabel, type MicInfo } from '../lib/micpref';
  let {
    label,
    mics,
    current,
    disabled = false,
    onpick,
    onopen,
  }: {
    label: string;
    mics: MicInfo[];
    current: string | undefined;
    disabled?: boolean;
    onpick: (id: string) => void;
    onopen?: () => void;
  } = $props();
</script>

<ActionMenu
  choice={{
    heading: 'Microphone',
    value: current ?? '',
    options: mics.map((m) => ({
      value: m.id,
      label: shortMicLabel(m.label, Infinity),
      title: m.label,
      testid: 'mic-option',
    })),
    onpick,
  }}
  sideOffset={8}
  {disabled}
  {onopen}
>
  {#snippet trigger({ props })}
    <button
      {...props}
      type="button"
      class="micpick"
      {disabled}
      title={disabled ? 'Finish the take to change microphone' : label}
      aria-label="Microphone{label
        ? `: ${shortMicLabel(label, Infinity)}`
        : ''}"
      data-testid="mic-picker"
    >
      <Mic size={16} aria-hidden="true" />
      <span class="name"
        ><span class="sr-only">Microphone: </span
        >{label ? shortMicLabel(label) : 'Microphone'}</span
      >
      {#if !disabled}
        <ChevronDown size={16} aria-hidden="true" />
      {/if}
    </button>
  {/snippet}
</ActionMenu>

<style>
  :global(.micpick) {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    max-width: 100%;
    height: var(--touch);
    padding: 0 var(--sp-4);
    border: 0;
    border-radius: var(--r-full);
    background: var(--surface-2);
    color: var(--text-muted);
    font: inherit;
    font-size: var(--fs-xs);
    font-weight: var(--fw-medium);
    cursor: pointer;
    transition: background-color var(--dur-instant) var(--ease-standard);
  }
  :global(.micpick:hover:not(:disabled)) {
    background: var(--surface-3);
  }
  :global(.micpick:disabled) {
    cursor: default;
  }
  :global(.micpick svg) {
    flex: none;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* no room for about eight characters beside the two icons: the icons alone */
  @container mic (max-width: calc(4.5em + 76px)) {
    .name {
      position: absolute;
      width: 1px;
      height: 1px;
      clip-path: inset(50%);
    }
  }
</style>
