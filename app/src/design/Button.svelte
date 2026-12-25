<script lang="ts">
  import { Button } from 'bits-ui';
  import type { Component, Snippet } from 'svelte';
  let {
    variant = 'secondary',
    size = 'md',
    icon: Icon,
    class: cls = '',
    busy = false,
    progress,
    cue = false,
    children,
    ...rest
  }: {
    /** primary: one per screen. secondary: outlined. tonal: soft accent fill. ghost: text only. danger: destructive. danger-outline: the first, not yet confirmed step of a destructive action.
     *  option: one of a short list to pick from: its words start at the left and wrap.
     *  stop: ends something that runs, with a heavy edge. record: the round red button that starts and stops a take; an icon only, its words are the accessible name. */
    variant?:
      | 'primary'
      | 'secondary'
      | 'tonal'
      | 'ghost'
      | 'danger'
      | 'danger-outline'
      | 'option'
      | 'stop'
      | 'record';
    /** md 44 px, lg 56 px pill. */
    size?: 'md' | 'lg';
    /** A Lucide icon component, shown before the label. */
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    /** The page's own placement, next to the primitive's classes. */
    class?: string;
    /** Its action is under way: the label says "Starting", the width holds and the focus stays. */
    busy?: boolean;
    /** record: the part of the ring around it that is filled, 0 to 1. Without it only the track shows. */
    progress?: number;
    /** record: a second ring pulses once, to point at it. */
    cue?: boolean;
    children: Snippet;
    [k: string]: unknown;
  } = $props();

  const R = 39;
  const C = 2 * Math.PI * R;
</script>

{#snippet glyph()}
  {#if Icon}
    <Icon size={20} aria-hidden="true" />
  {/if}
{/snippet}

<Button.Root
  {...rest}
  class={['btn', variant, size, cls, busy && 'busy', cue && 'cue']
    .filter(Boolean)
    .join(' ')}
  aria-disabled={busy || undefined}
>
  {#if variant === 'record'}
    <svg
      class="prog"
      viewBox="0 0 84 84"
      width="84"
      height="84"
      aria-hidden="true"
    >
      <circle class="track" cx="42" cy="42" r={R} />
      {#if progress !== undefined}
        <circle
          class="arc"
          cx="42"
          cy="42"
          r={R}
          stroke-dasharray={C}
          stroke-dashoffset={C * (1 - Math.min(1, Math.max(0, progress)))}
        />
      {/if}
    </svg>
    {#if Icon}
      <Icon size={24} aria-hidden="true" />
    {/if}
    <span class="sr-only">{@render children()}</span>
  {:else if busy}
    <span class="btn-hold">
      <span class="idle" aria-hidden="true"
        >{@render glyph()}{@render children()}</span
      >
      <span>{@render glyph()}Starting</span>
    </span>
  {:else}
    {@render glyph()}
    {@render children()}
  {/if}
</Button.Root>

<style>
  /* Design system v3: hover = darker fill plus elevation 2, active = pressed fill plus scale .98, focus-visible = 2 px
     ring (base.css), disabled = 45% opacity, no shadow. The class names are global: Dialog and menus use them too. */
  :global(.btn) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2);
    min-height: var(--touch);
    min-width: var(--touch);
    padding: 0 var(--sp-4);
    border-radius: var(--r-md);
    border: 1px solid transparent;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-weight: var(--fw-semibold);
    cursor: pointer;
    text-decoration: none;
    transition:
      background-color var(--dur-instant) var(--ease-standard),
      border-color var(--dur-instant) var(--ease-standard),
      color var(--dur-instant) var(--ease-standard),
      box-shadow var(--dur-fast) var(--ease-standard),
      transform var(--dur-instant) var(--ease-standard);
  }
  :global(.btn:not(.record)[data-button-root] > svg.lucide),
  .btn-hold > span > :global(svg.lucide) {
    flex: none;
    width: var(--icon-md);
    height: var(--icon-md);
  }
  :global(.btn.lg) {
    min-height: 56px;
    padding: 0 var(--sp-6);
    border-radius: var(--r-full);
    font-size: var(--fs-lg);
  }
  :global(.btn:active:not([disabled]):not(.busy)) {
    transform: scale(0.98);
  }
  :global(.btn.primary) {
    background: var(--accent);
    color: var(--on-accent);
  }
  :global(.btn.primary:hover:not([disabled]):not(.busy)) {
    background: var(--accent-hover);
    box-shadow: var(--elev-2);
  }
  :global(.btn.primary:active:not([disabled]):not(.busy)) {
    background: var(--accent-press);
  }
  :global(.btn.secondary) {
    border-color: var(--border-strong);
  }
  :global(.btn.secondary:hover:not([disabled]):not(.busy)) {
    background: var(--surface-2);
  }
  :global(.btn.secondary:active:not([disabled]):not(.busy)) {
    background: var(--surface-3);
  }
  :global(.btn.stop) {
    border: 2px solid var(--text);
  }
  :global(.btn.stop:hover:not([disabled]):not(.busy)) {
    background: var(--surface-2);
  }
  :global(.btn.stop:active:not([disabled]):not(.busy)) {
    background: var(--surface-3);
  }
  :global(.btn.tonal) {
    background: var(--accent-soft);
    color: var(--accent-link);
  }
  :global(.btn.tonal:hover:not([disabled]):not(.busy)) {
    background: var(--accent-soft-hover);
    color: var(--accent-link-hover);
  }
  :global(.btn.ghost) {
    background: transparent;
    color: var(--accent-link);
  }
  :global(.btn.ghost:hover:not([disabled]):not(.busy)) {
    background: var(--accent-soft);
  }
  :global(.btn.option) {
    flex-wrap: wrap;
    justify-content: flex-start;
    gap: var(--sp-1) var(--sp-2);
    padding: 0 var(--sp-2);
    border-radius: var(--r-xs);
    background: transparent;
    font-weight: var(--fw-regular);
    text-align: left;
  }
  :global(.btn.option:hover:not([disabled])) {
    background: var(--accent-soft);
  }
  :global(.btn.danger) {
    background: var(--danger);
    color: var(--on-danger);
  }
  :global(.btn.danger:hover:not([disabled]):not(.busy)) {
    box-shadow: var(--elev-2);
    filter: brightness(0.92);
  }
  :global(.btn.danger-outline) {
    background: transparent;
    color: var(--danger);
    border-color: var(--danger);
  }
  :global(.btn.danger-outline:hover:not([disabled]):not(.busy)) {
    background: var(--danger-soft);
  }
  :global(.btn.record) {
    position: relative;
    flex: none;
    width: 72px;
    height: 72px;
    /* room for the ring, which stands out around the button */
    margin-left: var(--sp-icon);
    padding: 0;
    border: 0;
    border-radius: var(--r-full);
    background: var(--record);
    color: var(--on-record);
    box-shadow: var(--elev-2);
  }
  :global(.btn.record:hover:not([disabled])) {
    box-shadow: var(--elev-3);
  }
  :global(.btn.record:focus-visible) {
    outline: 2px solid var(--on-record);
    outline-offset: -7px;
  }
  /* around the button, outside the focus ring: both are seen */
  :global(.btn.record.cue)::after {
    content: "";
    position: absolute;
    inset: -9px;
    border: 3px solid var(--record);
    border-radius: var(--r-full);
    animation: cue var(--dur-cue) var(--ease-standard) 1;
  }
  @keyframes cue {
    from {
      transform: scale(0.86);
      opacity: 0;
    }
    60% {
      transform: scale(1.1);
      opacity: 1;
    }
  }
  .prog {
    position: absolute;
    inset: -6px;
    transform: rotate(-90deg);
    fill: none;
    stroke-width: 4;
  }
  .track {
    stroke: var(--surface-3);
  }
  .arc {
    stroke: var(--text);
    stroke-linecap: round;
    transition: stroke-dashoffset var(--dur-tick) var(--ease-linear);
  }
  :global(.btn[aria-pressed="true"]:not(.primary)) {
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  :global(.btn.busy.busy) {
    background: var(--accent-soft);
    color: var(--accent-link);
    border: 2px solid var(--accent);
    box-shadow: none;
    cursor: default;
    animation: starting var(--dur-pulse) var(--ease-standard) infinite;
  }
  .btn-hold {
    display: grid;
  }
  .btn-hold > span {
    grid-area: 1 / 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2);
  }
  .btn-hold > .idle {
    visibility: hidden;
  }
  :global(.btn[disabled]) {
    opacity: 0.45;
    cursor: not-allowed;
    box-shadow: none;
  }
</style>
