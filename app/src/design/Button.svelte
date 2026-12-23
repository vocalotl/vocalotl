<script lang="ts">
  import { Button } from 'bits-ui';
  import type { Component, Snippet } from 'svelte';
  let {
    variant = 'secondary',
    size = 'md',
    icon: Icon,
    class: cls = '',
    busy = false,
    children,
    ...rest
  }: {
    /** primary: one per screen. secondary: outlined. tonal: soft accent fill. ghost: text only. danger: destructive. danger-outline: the first, not yet confirmed step of a destructive action. */
    variant?:
      'primary' | 'secondary' | 'tonal' | 'ghost' | 'danger' | 'danger-outline';
    /** md 44 px, lg 56 px pill. */
    size?: 'md' | 'lg';
    /** A Lucide icon component, shown before the label. */
    icon?: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    /** The page's own placement, next to the primitive's classes. */
    class?: string;
    /** Its action is under way: the label says "Starting", the width holds and the focus stays. */
    busy?: boolean;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

{#snippet glyph()}
  {#if Icon}
    <Icon size={size === 'lg' ? 20 : 18} aria-hidden="true" />
  {/if}
{/snippet}

<Button.Root
  {...rest}
  class={['btn', variant, size, cls, busy && 'busy'].filter(Boolean).join(' ')}
  aria-disabled={busy || undefined}
>
  {#if busy}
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
  :global(.btn.tonal) {
    background: var(--accent-soft);
    color: var(--accent-link, var(--accent));
  }
  :global(.btn.tonal:hover:not([disabled]):not(.busy)) {
    background: color-mix(in srgb, var(--accent) 18%, var(--surface));
  }
  :global(.btn.ghost) {
    background: transparent;
    color: var(--accent-link, var(--accent));
  }
  :global(.btn.ghost:hover:not([disabled]):not(.busy)) {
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
  :global(.btn[aria-pressed="true"]:not(.primary)) {
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  :global(.btn.busy.busy) {
    background: var(--accent-soft);
    color: var(--accent-link, var(--accent));
    border: 2px solid var(--accent);
    box-shadow: none;
    cursor: default;
    animation: starting 1.6s var(--ease-standard) infinite;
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
