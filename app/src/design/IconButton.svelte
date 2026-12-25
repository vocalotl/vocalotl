<script lang="ts">
  // Icon-only button: `label` is both the accessible name and the tooltip text (design system: tooltip names the action
  // and its shortcut; appears after 400 ms, leaves after 100 ms;
  // focus shows it only for the keyboard, so a sheet that opens on its close button does not open with a tooltip).
  // `boxed` is the map-control look; with `fill` a pressed one is filled in the accent. `round` is the bordered circle
  // beside a heading. With `words` it is a round tool with a stronger edge that shows them from 1024 px, and it has no
  // tooltip. A link with `href`, unless disabled.
  import { Tooltip } from 'bits-ui';
  import type { Component } from 'svelte';
  let {
    icon: Icon,
    label,
    shortcut,
    boxed = false,
    round = false,
    words,
    href,
    fill = false,
    size = 20,
    ...rest
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    label: string;
    shortcut?: string;
    boxed?: boolean;
    round?: boolean;
    words?: string;
    href?: string;
    fill?: boolean;
    size?: number;
    [k: string]: unknown;
  } = $props();
</script>

{#if words}
  <button type="button" class="iconbtn round tool" aria-label={label} {...rest}>
    <Icon {size} aria-hidden="true" /><span class="lbl">{words}</span>
  </button>
{:else}
  <Tooltip.Provider
    delayDuration={400}
    skipDelayDuration={100}
    ignoreNonKeyboardFocus
  >
    <Tooltip.Root>
      <Tooltip.Trigger
        class={[
          'iconbtn',
          boxed && 'boxed',
          round && 'round',
          fill && 'fill',
        ]}
        aria-label={label}
        {...rest}
      >
        {#snippet child({ props })}
          {#if href && !props.disabled}
            <a {...props} type={undefined} {href}>
              <Icon {size} aria-hidden="true" />
            </a>
          {:else}
            <button {...props}>
              <Icon {size} aria-hidden="true" />
            </button>
          {/if}
        {/snippet}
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
{/if}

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
    text-decoration: none;
    transition:
      background-color var(--dur-instant) var(--ease-standard),
      color var(--dur-instant) var(--ease-standard),
      transform var(--dur-instant) var(--ease-standard);
  }
  :global(.iconbtn:disabled),
  :global(.iconbtn[aria-disabled="true"]) {
    cursor: default;
  }
  /* the icon fades, not the button: a focus ring stays at full strength */
  :global(.iconbtn:disabled svg),
  :global(.iconbtn[aria-disabled="true"] svg) {
    opacity: 0.45;
  }
  /* a disabled button is not clickable, so it does not answer the pointer */
  :global(.iconbtn:hover:not(:disabled):not([aria-disabled="true"])) {
    background: var(--surface-2);
    color: var(--text);
  }
  :global(.iconbtn:active:not(:disabled):not([aria-disabled="true"])) {
    transform: scale(0.96);
  }
  :global(.iconbtn.boxed) {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    box-shadow: var(--elev-1);
  }
  :global(.iconbtn.boxed:hover:not(:disabled):not([aria-disabled="true"])) {
    background: var(--surface-2);
  }
  :global(.iconbtn.boxed:disabled),
  :global(.iconbtn.boxed[aria-disabled="true"]) {
    background: transparent;
    border-color: color-mix(in srgb, var(--border) 45%, transparent);
    box-shadow: none;
  }
  :global(.iconbtn.round) {
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--text);
  }
  :global(.iconbtn.round:disabled),
  :global(.iconbtn.round[aria-disabled="true"]) {
    color: var(--text-muted);
    opacity: 0.45;
  }
  :global(.iconbtn.round:disabled svg),
  :global(.iconbtn.round[aria-disabled="true"] svg) {
    opacity: 1;
  }
  :global(.iconbtn.tool) {
    border-color: var(--border-strong);
  }
  :global(.iconbtn.tool[aria-pressed="true"]) {
    background: var(--accent-soft);
    border: 2px solid var(--accent);
  }
  .lbl {
    display: none;
  }
  @media (min-width: 1024px) {
    :global(.iconbtn.tool) {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: var(--sp-2);
      width: 100%;
      padding: 0 var(--sp-4);
      font: inherit;
      font-weight: var(--fw-semibold);
    }
    .lbl {
      display: inline;
    }
  }
  :global(.iconbtn.fill[aria-pressed="true"]:not(:disabled)) {
    color: var(--accent-link);
  }
  :global(.iconbtn.fill[aria-pressed="true"] svg) {
    fill: currentColor;
  }
  /* Tooltip: inverted surface, radius 4, elevation 2; fades in (150 ms), out (100 ms). */
  :global(.tip) {
    z-index: var(--z-tooltip);
    max-width: 18rem;
    padding: var(--sp-1) var(--sp-2);
    border-radius: var(--r-xs);
    background: var(--text);
    color: var(--surface);
    font-size: var(--fs-xs);
    font-weight: var(--fw-medium);
    box-shadow: var(--elev-2);
    animation: tip-in var(--dur-fast) var(--ease-standard);
  }
  :global(.tip[data-state="closed"]) {
    animation: tip-out var(--dur-instant) var(--ease-exit) forwards;
  }
  @keyframes tip-in {
    from {
      opacity: 0;
    }
  }
  @keyframes tip-out {
    to {
      opacity: 0;
    }
  }
  :global(.tip kbd) {
    margin-left: var(--sp-2);
    font: inherit;
    opacity: 0.75;
  }
</style>
