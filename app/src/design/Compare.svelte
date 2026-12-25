<script lang="ts">
  // Two takes side by side: what they are compared with, then one CompareRow for each part.
  import type { Snippet } from 'svelte';
  let {
    label,
    note,
    stacked = false,
    children,
    ...rest
  }: {
    label: string;
    /** What the other take is: its day. */
    note: string;
    /** The note follows the label on its line (a phone), not under it. */
    stacked?: boolean;
    children: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<section {...rest} class="compare" aria-label={label}>
  <div class="head">
    {label}
    {#if stacked}
      &nbsp;·&nbsp;
    {:else}
      <br />
    {/if}
    <span>{note}</span>
  </div>
  {@render children()}
</section>

<style>
  .compare {
    display: grid;
    grid-template-columns: auto 1fr 1fr;
    gap: var(--sp-2) var(--sp-6);
    align-items: center;
    padding: var(--sp-3) var(--sp-5);
    background: var(--surface-2);
    border-radius: var(--r-lg);
    font-size: var(--fs-sm);
  }
  .head {
    font-weight: var(--fw-semibold);
  }
  .head span {
    color: var(--text-muted);
    font-weight: var(--fw-regular);
  }
  @media (max-width: 639px) {
    .compare {
      grid-template-columns: 1fr;
      padding: var(--sp-3) var(--sp-4);
    }
  }
</style>
