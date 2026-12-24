<script lang="ts">
  // One measurement of a voice (docs/design/mockups/map-measures-final.html). Closed: name, value and your difference,
  // and the small picture, as one button. Open: the full picture, the numbers of both voices and what the measurement is.
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ShapeNames from './ShapeNames.svelte';
  import VoiceShapes, { type Curves } from './VoiceShapes.svelte';

  let {
    name,
    number,
    unit,
    word = null,
    diff = null,
    curves,
    labels,
    voice,
    you,
    takes,
    means,
    picture,
    open = false,
    heading = false,
    ontoggle,
  }: {
    name: string;
    /** Null: not measured. */
    number: string | null;
    unit: string;
    /** Said instead of the number, for a measurement without a unit. */
    word?: string | null;
    /** Your difference: `text` as drawn ('' for none), `spoken` as said. */
    diff?: { text: string; spoken: string } | null;
    curves: Curves;
    labels: boolean;
    voice?: number[];
    you?: number[];
    takes: { who: string; value: string; range: string | null }[];
    means: string;
    /** The full picture, said to a screen reader. */
    picture: string;
    open?: boolean;
    /** Name the shapes over this row's picture: the first row of a list. */
    heading?: boolean;
    ontoggle: () => void;
  } = $props();

  const peak = (heights: number[]) =>
    heights.indexOf(Math.max(...heights)) / (heights.length - 1);
  const names = (long: boolean) => {
    const voices = long ? ' voices' : '';
    if (!labels || !curves.M || !curves.F)
      return [
        {
          text: long ? 'All voices on the map' : 'All voices',
          at: 0.5,
          tone: 'all' as const,
        },
      ];
    return [
      { text: `Male${voices}`, at: peak(curves.M), tone: 'male' as const },
      { text: `Female${voices}`, at: peak(curves.F), tone: 'female' as const },
    ];
  };
</script>

<li data-testid="measure">
  {#if heading && !open}
    <div class="cols">
      <div class="over"><ShapeNames names={names(false)} /></div>
    </div>
  {/if}
  <button
    type="button"
    class="cols row"
    aria-expanded={open}
    onclick={ontoggle}
  >
    <span class="text">
      <span class="name">{name}</span><span class="sr-only">:</span>
      {#if number === null}
        <span class="value none">Not measured</span>
      {:else}
        <span class="value num">
          <span>
            {#if word}
              {word}
            {:else}
              {number} <span class="unit">{unit}</span>
            {/if}
          </span>
          {#if diff?.text}
            <span class="diff" aria-hidden="true" data-testid="diff">
              <svg width="10" height="10" viewBox="-5 -5 10 10">
                <path d="M0 -4.2l4.2 4.2l-4.2 4.2l-4.2 -4.2z" /></svg
              >{diff.text}
            </span>
          {/if}
        </span>
        {#if diff}
          <span class="sr-only">, {diff.spoken}</span>
        {/if}
      {/if}
    </span>
    <span class="picture">
      {#if !open}
        {#if heading}
          <span class="within"><ShapeNames names={names(false)} /></span>
        {/if}
        <VoiceShapes {curves} {labels} {voice} {you} />
      {/if}
    </span>
    <span class="chev"><ChevronDown size={16} aria-hidden="true" /></span>
  </button>
  {#if open}
    <div class="detail">
      <ShapeNames names={names(true)} />
      <VoiceShapes {curves} {labels} {voice} {you} full label={picture} />
      <table class="num">
        <thead>
          <tr>
            <td></td>
            <td></td>
            <th scope="col">Other recordings, usually</th>
          </tr>
        </thead>
        <tbody>
          {#each takes as t, i (t.who)}
            <tr class:other={i > 0}>
              <th scope="row">{t.who}</th>
              <td class:none={t.range === null}>{t.value}</td>
              <td>{t.range ?? ''}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p>{means}</p>
    </div>
  {/if}
</li>

<style>
  li {
    list-style: none;
    /* large text in a narrow box: the picture goes under the value, at full width */
    container-type: inline-size;
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 10.7em) minmax(var(--sp-16), 1fr) var(
        --icon-sm
      );
    align-items: center;
    gap: var(--sp-3);
    font-size: var(--fs-sm);
  }
  .over {
    grid-column: 2;
    min-width: 0;
  }
  .row {
    width: calc(100% + 2 * var(--sp-2));
    min-height: calc(var(--touch) + var(--sp-2));
    margin: 0 calc(-1 * var(--sp-2));
    padding: var(--sp-1) var(--sp-2);
    border: 0;
    border-radius: var(--r-md);
    background: none;
    color: var(--text);
    font-family: inherit;
    line-height: var(--lh-snug);
    text-align: left;
    cursor: pointer;
  }
  /* inside the row: outside it the ring lies over the heading above the first one */
  .row:focus-visible {
    outline-offset: -2px;
  }
  .row:hover {
    background: var(--surface-2);
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .name {
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  .value {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: var(--sp-icon);
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
  }
  .unit {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .none {
    font-weight: var(--fw-regular);
    color: var(--text-muted);
  }
  .diff {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    font-size: var(--fs-xs);
    font-weight: var(--fw-regular);
    color: var(--text-muted);
    white-space: nowrap;
  }
  .diff path {
    fill: var(--you);
    stroke: var(--you-ring);
  }
  .picture {
    display: block;
    min-width: 0;
  }
  .within {
    display: none;
  }
  .chev {
    display: inline-flex;
    color: var(--text-muted);
    transition: transform var(--dur-base) var(--ease-standard);
  }
  [aria-expanded="true"] .chev {
    transform: rotate(180deg);
  }
  .detail {
    padding: var(--sp-1) 0 var(--sp-4);
    font-size: var(--fs-sm);
    line-height: var(--lh-body);
  }
  table {
    width: 100%;
    margin: var(--sp-1) 0 var(--sp-2);
    border-collapse: collapse;
  }
  th,
  td {
    text-align: left;
    vertical-align: baseline;
    font-weight: var(--fw-regular);
  }
  tbody tr > * {
    padding-right: var(--sp-2);
    font-weight: var(--fw-semibold);
  }
  tr > :last-child {
    padding-right: 0;
    text-align: right;
  }
  thead th {
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  tbody tr.other > * {
    font-weight: var(--fw-regular);
    color: var(--text-muted);
  }
  tbody td.none {
    font-weight: var(--fw-regular);
    color: var(--text-muted);
  }
  p {
    margin: 0;
  }
  /* 16rem is under every panel at normal text size (18rem on a 320 px phone), and over every one at 200 % */
  @container (max-width: 16rem) {
    .cols {
      grid-template-columns: minmax(0, 1fr) var(--icon-sm);
    }
    .over {
      display: none;
    }
    .picture {
      grid-area: 2 / 1 / 3 / -1;
    }
    .chev {
      grid-area: 1 / 2;
    }
    .within {
      display: block;
    }
    tr {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      column-gap: var(--sp-3);
    }
    thead td {
      display: none;
    }
    thead th {
      text-align: left;
    }
    tbody th {
      flex-basis: 100%;
    }
    tbody tr > * {
      padding-right: 0;
    }
    tbody tr {
      margin-top: var(--sp-2);
    }
  }
</style>
