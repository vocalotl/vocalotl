<script lang="ts">
  // Labelled bars on one scale from 0 to `max`; the weakest row carries an icon, bold text and an ink bar.
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  let {
    rows,
    max,
  }: {
    rows: { label: string; text: string; value: number; weak?: boolean }[];
    max: number;
  } = $props();
</script>

<ul class="bars">
  {#each rows as r (r.label)}
    <li class={[r.weak && 'lo']}>
      <span class="bl">
        {#if r.weak}
          <TriangleAlert size={16} aria-hidden="true" /><span class="sr-only"
            >Weakest:
          </span>
        {/if}
        <span>{r.label}</span>
      </span>
      <b>{r.text}</b>
      <span class="t" aria-hidden="true"
        ><i style:width="{((r.value / max) * 100).toFixed(1)}%"></i
      ></span>
    </li>
  {/each}
</ul>

<style>
  .bars {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
    container-type: inline-size;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, auto);
    gap: 2px var(--sp-2);
    align-items: end;
  }
  .bl {
    display: flex;
    gap: var(--sp-icon);
  }
  .bl :global(svg) {
    flex: none;
    margin-top: var(--sp-1);
  }
  b {
    font-variant-numeric: tabular-nums;
  }
  .t {
    grid-column: 1 / -1;
    height: 8px;
    border-radius: var(--r-full);
    background: var(--surface-2);
    box-shadow: inset 0 0 0 1px var(--border);
  }
  i {
    display: block;
    height: 100%;
    min-width: 3px;
    border-radius: var(--r-full);
    background: var(--accent-data);
  }
  .lo {
    font-weight: var(--fw-semibold);
  }
  .lo i {
    background: var(--text);
  }
  @media (forced-colors: active) {
    i {
      forced-color-adjust: none;
    }
  }
  /* large text or a narrow card: the value stands under its label */
  @container (max-width: 14rem) {
    li {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
