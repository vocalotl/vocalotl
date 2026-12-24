<script lang="ts">
  // Segmented control, 2 to 3 options: role=group with aria-pressed buttons; the selected one is a raised surface.
  import type { Component } from 'svelte';
  let {
    options,
    value = $bindable(),
    label,
  }: {
    options: {
      id: string;
      label: string;
      icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    }[];
    value: string;
    label: string;
  } = $props();
</script>

<div class="seg" role="group" aria-label={label}>
  {#each options as o (o.id)}
    <button
      type="button"
      aria-pressed={value === o.id}
      onclick={() => (value = o.id)}
    >
      {#if o.icon}
        <o.icon size={16} aria-hidden="true" />
      {/if}
      {o.label}
    </button>
  {/each}
</div>

<style>
  /* the whole 44 px answers the pointer; the raised part is drawn inside it */
  .seg {
    display: inline-flex;
    flex-wrap: wrap;
    max-width: 100%;
    border-radius: var(--r-full);
    background: var(--surface-2);
  }
  button {
    position: relative;
    z-index: 0;
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    min-height: var(--touch);
    padding: 0 var(--sp-4);
    border: 0;
    border-radius: var(--r-full);
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    cursor: pointer;
    transition: color var(--dur-fast) var(--ease-standard);
  }
  button::before {
    content: "";
    position: absolute;
    inset: var(--sp-1);
    z-index: -1;
    border-radius: var(--r-full);
    transition: background-color var(--dur-base) var(--ease-standard);
  }
  button:hover {
    color: var(--text);
  }
  button[aria-pressed="true"] {
    color: var(--text);
  }
  button[aria-pressed="true"]::before {
    background: var(--surface);
    box-shadow: var(--elev-1);
  }
</style>
