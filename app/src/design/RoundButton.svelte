<script lang="ts">
  // A round 44 px button with a border and one icon: the arrows between sessions, the `...` of a page header (`plain`: no
  // border). A link with `href`; without one, or when `disabled`, a button. The name is always given in `label`.
  import type { Component } from 'svelte';
  let {
    icon: Icon,
    label,
    href,
    plain = false,
    disabled = false,
    ...rest
  }: {
    icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    label: string;
    href?: string;
    plain?: boolean;
    disabled?: boolean;
    [k: string]: unknown;
  } = $props();
</script>

{#if href && !disabled}
  <a {...rest} class="round" class:plain {href} aria-label={label}>
    <Icon size={20} aria-hidden="true" />
  </a>
{:else}
  <button
    type="button"
    {...rest}
    class="round"
    class:plain
    {disabled}
    aria-label={label}
  >
    <Icon size={20} aria-hidden="true" />
  </button>
{/if}

<style>
  .round {
    display: inline-grid;
    place-items: center;
    width: var(--touch);
    height: var(--touch);
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--r-full);
    background: var(--surface);
    color: var(--text);
    cursor: pointer;
    text-decoration: none;
  }
  .plain {
    border-color: transparent;
    background: transparent;
    color: var(--text-muted);
  }
  .round:hover:not(:disabled) {
    background: var(--surface-2);
  }
  .round:disabled {
    color: var(--text-muted);
    opacity: 0.45;
    cursor: default;
  }
  .round:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
</style>
