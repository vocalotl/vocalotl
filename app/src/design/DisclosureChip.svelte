<script lang="ts">
  // A pill that opens and closes a panel of the page (`controls` is the panel's id). The border says how the panel's subject
  // is: `ok`, `warn`, or `accent` for a plain action.
  import type { Snippet } from 'svelte';
  let {
    open,
    controls,
    tone = 'ok',
    children,
    ...rest
  }: {
    open: boolean;
    controls: string;
    tone?: 'ok' | 'warn' | 'accent';
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<button
  type="button"
  {...rest}
  class="chip {tone}"
  aria-expanded={open}
  aria-controls={controls}
>
  {@render children()}
</button>

<style>
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    min-height: var(--touch);
    padding: 0 var(--sp-3);
    border-radius: var(--r-full);
    border: 1px solid var(--ok);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    cursor: pointer;
    text-align: left;
  }
  .chip:hover:where(:not(:disabled)) {
    background: var(--surface-2);
  }
  .chip.warn {
    border-color: var(--warn);
  }
  .chip.accent {
    background: var(--accent-soft);
    border-color: var(--accent);
  }
  .chip:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }
</style>
