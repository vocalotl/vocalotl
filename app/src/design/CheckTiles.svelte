<script lang="ts">
  // One tile for each thing that was checked: its name, what was found, and whether that is fine. A tile with something to
  // look at is washed; one that could not be checked is grey.
  import Check from '@lucide/svelte/icons/check';
  import Minus from '@lucide/svelte/icons/minus';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import type { Component } from 'svelte';
  let {
    tiles,
  }: {
    tiles: {
      id: string;
      icon: Component<{ size?: number; 'aria-hidden'?: 'true' }>;
      label: string;
      value: string;
      status: 'ok' | 'warn' | 'skip';
    }[];
  } = $props();
</script>

<ul class="checks">
  {#each tiles as t (t.id)}
    <li class="chk {t.status}" data-testid="check-{t.id}">
      <div class="line">
        <t.icon size={16} aria-hidden="true" />{t.label}
        <span class="value">{t.value}</span>
        {#if t.status === 'ok'}
          <span class="said"><Check size={16} aria-hidden="true" /></span>
          <span class="sr-only">fine</span>
        {:else if t.status === 'warn'}
          <span class="said"
            ><TriangleAlert size={16} aria-hidden="true"
          /></span>
          <span class="sr-only">needs a look</span>
        {:else}
          <Minus size={16} aria-hidden="true" />
        {/if}
      </div>
    </li>
  {/each}
</ul>

<style>
  .checks {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--sp-2);
  }
  .chk {
    container-type: inline-size;
    display: grid;
    align-items: center;
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--surface-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .line {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  /* large text, or a narrow tile: what was found takes a line of its own */
  @container (max-width: 11rem) {
    .line {
      flex-wrap: wrap;
    }
  }
  .value {
    margin-left: auto;
    color: var(--text-muted);
    font-size: var(--fs-xs);
    font-variant-numeric: tabular-nums;
  }
  .said {
    display: contents;
    color: var(--ok);
  }
  .warn {
    background: var(--warn-soft);
  }
  .warn .said {
    color: var(--warn);
  }
  .skip {
    color: var(--text-muted);
  }
  @media (max-width: 1024px) {
    .checks {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 639px) {
    .checks {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
