<script lang="ts">
  // One measure of your own change, under a hairline: its name, what became of it, then the number beside a picture or
  // a line of words.
  import type { Component, Snippet } from 'svelte';
  let {
    name,
    id,
    said,
    value,
    children,
    ...rest
  }: {
    name: string;
    id: string;
    /** What became of it, at the end of the name's line. `out`: it left the noise band. */
    said: {
      icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
      text: string;
      out?: boolean;
      testid?: string;
    };
    /** Without one there is nothing under the name. */
    value?: string;
    children?: Snippet;
    [k: string]: unknown;
  } = $props();
</script>

<div {...rest} class="change-row">
  <div class="head">
    <span class="name" {id}>{name}</span>
    <span class={['said', said.out && 'out']} data-testid={said.testid}>
      <said.icon size={16} aria-hidden="true" />{said.text}
    </span>
  </div>
  {#if value !== undefined}
    <div class="meas">
      <span class="value">{value}</span>
      {@render children?.()}
    </div>
  {/if}
</div>

<style>
  .change-row {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding-top: var(--sp-4);
    border-top: 1px solid var(--border);
    container-type: inline-size;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3);
  }
  .name {
    font-weight: var(--fw-semibold);
  }
  .said {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    font-weight: var(--fw-semibold);
    font-size: var(--fs-sm);
    color: var(--text-muted);
  }
  .out {
    color: var(--accent-link);
  }
  /* large text on a phone: the words go under the number */
  .meas {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-4);
  }
  .value {
    min-width: 6.5rem;
    font-size: var(--fs-lg);
    font-weight: var(--fw-semibold);
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 639px) {
    .value {
      min-width: 5.5rem;
    }
  }
</style>
