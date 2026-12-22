<script lang="ts">
  // Icon-only button: `label` is both the accessible name and the tooltip text (design system: tooltip names the action
  // and its shortcut; appears after 400 ms, leaves after 100 ms). `boxed` is the map-control look.
  import { Tooltip } from 'bits-ui';
  import type { Component } from 'svelte';
  let {
    icon: Icon,
    label,
    shortcut,
    boxed = false,
    size = 20,
    ...rest
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    label: string;
    shortcut?: string;
    boxed?: boolean;
    size?: number;
    [k: string]: unknown;
  } = $props();
</script>

<Tooltip.Provider delayDuration={400} skipDelayDuration={100}>
  <Tooltip.Root>
    <Tooltip.Trigger
      class="iconbtn {boxed ? 'boxed' : ''}"
      aria-label={label}
      {...rest}
    >
      <Icon {size} aria-hidden="true" />
    </Tooltip.Trigger>
    <Tooltip.Portal>
      <Tooltip.Content class="tip" sideOffset={6}>
        {label}
        {#if shortcut}
          <kbd>{shortcut}</kbd>
        {/if}
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>
</Tooltip.Provider>

<style>
  :global(.iconbtn) {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: var(--touch);
    height: var(--touch);
    padding: 0;
    border: 0;
    border-radius: var(--r-full);
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
    transition:
      background-color var(--dur-instant) var(--ease-standard),
      color var(--dur-instant) var(--ease-standard),
      transform var(--dur-instant) var(--ease-standard);
  }
  :global(.iconbtn:disabled) {
    cursor: default;
  }
  /* a disabled button is not clickable, so it does not answer the pointer */
  :global(.iconbtn:hover:not(:disabled)) {
    background: var(--surface-2);
    color: var(--text);
  }
  :global(.iconbtn:active:not(:disabled)) {
    transform: scale(0.96);
  }
  :global(.iconbtn.boxed) {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    box-shadow: var(--elev-1);
  }
  :global(.iconbtn.boxed:hover:not(:disabled)) {
    background: var(--surface-2);
  }
  :global(.tip kbd) {
    margin-left: var(--sp-2);
    font: inherit;
    opacity: 0.75;
  }
</style>
