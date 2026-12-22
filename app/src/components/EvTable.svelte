<script lang="ts">
  // A plain evidence table. On phones each row becomes a small block with "label: value" lines (no sideways scrolling).
  let {
    id,
    head,
    rows,
    bars,
  }: {
    id: string;
    head: string[];
    rows: (string | number)[][];
    /** Optional 0..1 share per row, drawn as a small bar in the last column. */
    bars?: number[];
  } = $props();
  // Short names and values stay on one line on wide screens; long ones (a whole sentence) may wrap rather than push the table out.
  const SHORT_NAME = 24;
  const SHORT_VALUE = 16;
</script>

<table class="stk" aria-labelledby={id}>
  <thead>
    <tr>
      {#each head as h, i (i)}
        <th scope="col" class:r={i > 0}>{h}</th>
      {/each}
      {#if bars}
        <th scope="col"><span class="sr-only">Share</span></th>
      {/if}
    </tr>
  </thead>
  <tbody>
    {#each rows as r, ri (ri)}
      <tr>
        <th scope="row" class:nw={String(r[0]).length <= SHORT_NAME}>{r[0]}</th>
        {#each r.slice(1) as c, i (i)}
          <td
            class="r"
            class:blank={c === ''}
            class:nw={String(c).length <= SHORT_VALUE}
            data-l={head[i + 1]}
          >
            {c}
          </td>
        {/each}
        {#if bars}
          <td class="barc" aria-hidden="true">
            <span class="bar"
              ><i style="width:{Math.round(bars[ri] * 100)}%"></i
            ></span>
          </td>
        {/if}
      </tr>
    {/each}
  </tbody>
</table>

<style>
  .stk {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  th,
  td {
    padding: var(--sp-2) var(--sp-3) var(--sp-2) 0;
    border-top: 1px solid var(--border);
    text-align: left;
    vertical-align: middle;
    font-variant-numeric: tabular-nums;
  }
  thead th {
    border-top: 0;
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--text-muted);
    vertical-align: bottom;
  }
  tbody th {
    font-weight: var(--fw-medium);
  }
  /* Row names and values ("May sound masculine", "0.90 and above") stay on one line where the table has room. */
  @media (min-width: 640px) {
    tbody .nw {
      white-space: nowrap;
    }
  }
  .r {
    text-align: right;
  }
  .barc {
    width: 20%;
    min-width: 70px;
  }
  .bar {
    display: block;
    height: 8px;
    border-radius: var(--r-full);
    background: var(--surface-2);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--accent-data);
  }
  @media (max-width: 639px) {
    thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .stk,
    tbody,
    tr,
    th,
    td {
      display: block;
      width: auto;
    }
    tr {
      padding: var(--sp-3) 0;
      border-top: 1px solid var(--border);
    }
    tr:first-child {
      border-top: 0;
    }
    th,
    td {
      border: 0;
      padding: 2px 0;
      text-align: left;
    }
    /* Phone rows read "label: value" from the left (perception-evidence-390), and a row with no value has no line. */
    .r {
      text-align: left;
    }
    .blank {
      display: none;
    }
    td[data-l]::before {
      content: attr(data-l) ": ";
      color: var(--text-muted);
    }
    .barc {
      width: auto;
    }
  }
</style>
