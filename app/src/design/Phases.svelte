<script lang="ts">
  // The steps of something timed, side by side: what is done, what runs (it fills as its time passes) and what follows.
  import Check from '@lucide/svelte/icons/check';
  import type { Component } from 'svelte';
  let {
    phases,
    current,
    fraction,
    ...rest
  }: {
    phases: readonly {
      name: string;
      icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
    }[];
    current: number;
    /** 0 to 1 of the one that runs. */
    fraction: number;
    [k: string]: unknown;
  } = $props();
</script>

<div {...rest} class="phases">
  {#each phases as p, i (i)}
    <div class="ph" class:done={i < current} class:now={i === current}>
      {#if i === current}
        <span class="fill" style:width="{fraction * 100}%"></span>
      {/if}
      {#if i < current}
        <Check size={20} aria-hidden="true" />
      {:else}
        <p.icon size={20} aria-hidden="true" />
      {/if}
      <span>{p.name}</span>
    </div>
  {/each}
</div>

<style>
  .phases {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 5rem), 1fr));
    gap: var(--sp-1);
  }
  .ph {
    position: relative;
    overflow: hidden;
    display: flex;
    flex-wrap: wrap;
    align-content: center;
    align-items: center;
    justify-content: center;
    gap: var(--sp-icon);
    min-height: 64px;
    border-radius: var(--r-md);
    background: var(--surface-2);
    color: var(--text-muted);
    font-weight: var(--fw-semibold);
  }
  .ph > :global(*) {
    position: relative;
  }
  .ph > :global(svg.lucide) {
    width: var(--icon-md);
    height: var(--icon-md);
  }
  .ph.done {
    background: var(--ok-soft);
    color: var(--ok);
  }
  .ph.now {
    color: var(--text);
    outline: 2px solid var(--accent);
  }
  .ph > .fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--accent-soft);
    transition: width var(--dur-instant) var(--ease-linear);
  }
  @media (max-width: 639px) {
    .ph {
      /* 52 px; large text gets the 64 it has elsewhere */
      min-height: min(3.25rem, 64px);
      font-size: var(--fs-sm);
    }
  }
</style>
