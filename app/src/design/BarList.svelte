<script lang="ts">
  // Labelled bars on one scale from 0 to `max`; the weakest row carries an icon, bold text and an ink bar. `inline`: each
  // bar between its name and its figure, small.
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  let {
    rows,
    max,
    inline = false,
  }: {
    rows: { label: string; text: string; value: number; weak?: boolean }[];
    max: number;
    inline?: boolean;
  } = $props();
</script>

<ul class={['bars', inline && 'inline']}>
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
    gap: calc(var(--sp-1) / 2) var(--sp-2);
    align-items: end;
  }
  .bl {
    display: flex;
    gap: var(--sp-icon);
  }
  .bl > :global(svg.lucide) {
    flex: none;
    width: var(--icon-sm);
    height: var(--icon-sm);
    margin-top: calc((1lh - var(--icon-sm)) / 2);
  }
  b {
    font-variant-numeric: tabular-nums;
  }
  .t {
    grid-column: 1 / -1;
    height: 8px;
    border-radius: var(--r-full);
    background: var(--surface-2);
    box-shadow: var(--track-edge);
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
  .inline {
    gap: var(--sp-2);
    max-width: 420px;
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
  }
  .inline li {
    grid-template-columns: minmax(0, 8.5em) minmax(0, 1fr) 3em;
    align-items: center;
    gap: var(--sp-3);
  }
  .inline b {
    order: 1;
    text-align: right;
  }
  .inline .t {
    grid-column: auto;
    box-shadow: none;
  }
  .inline i {
    min-width: 0;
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
    .inline li {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
    }
    .inline .t {
      order: 2;
      flex: 1 1 100%;
    }
  }
</style>
