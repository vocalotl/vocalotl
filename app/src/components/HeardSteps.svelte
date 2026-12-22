<script lang="ts">
  // The five steps of "Heard as" (docs/design/mockups/map-heard.html), for a comparison voice and for your own result:
  // the solid step is the estimate, pale outlined steps are where one take can land, ◆ marks your latest result.
  // One image to a screen reader: `label` says what the headline next to it does not.
  import { BAND_SHORT, type Band } from '../lib/perception';

  let {
    band = null,
    lo = null,
    hi = null,
    you = null,
    marker = false,
    label,
    solidKey,
    paleKey = 'One take',
  }: {
    /** null: no estimate, dashed empty steps. */
    band?: Band | null;
    lo?: Band | null;
    hi?: Band | null;
    /** Your latest result, marked with ◆. */
    you?: Band | null;
    /** Keep the row above the steps for ◆. */
    marker?: boolean;
    label: string;
    /** Key under the steps: what the solid step is, when it needs saying. */
    solidKey?: string;
    paleKey?: string;
  } = $props();

  const ranged = (i: number) =>
    lo !== null && hi !== null && i >= lo && i <= hi && i !== band;
  const anyRange = $derived(BAND_SHORT.some((_, i) => ranged(i)));
  const key = $derived(
    band !== null && (!!solidKey || anyRange || you !== null),
  );
</script>

<div
  class="hsteps"
  class:none={band === null}
  role="img"
  aria-label={label}
  data-testid="heard-steps"
>
  {#each BAND_SHORT as s, i (s)}
    <span class:rg={ranged(i)} class:cur={i === band} data-step={i + 1}>
      {#if marker && band !== null}
        <span class="you">
          {#if you === i}
            <svg
              width="18"
              height="18"
              viewBox="-9 -9 18 18"
              aria-hidden="true"
              data-testid="heard-you"
            >
              <path d="M0 -7.5L7.5 0L0 7.5L-7.5 0Z" />
            </svg>
          {/if}
        </span>
      {/if}
      <span class="blk"></span>
      {#if band !== null}
        <span class="sl">{s}</span>
      {/if}
    </span>
  {/each}
</div>
{#if key}
  <div class="hkey" aria-hidden="true" data-testid="heard-key">
    {#if solidKey}
      <span><i class="sw solid"></i>{solidKey}</span>
    {/if}
    {#if anyRange}
      <span><i class="sw pale"></i>{paleKey}</span>
    {/if}
    {#if you !== null}
      <span
        ><svg
          class="you-key"
          aria-hidden="true"
          width="12"
          height="12"
          viewBox="-6 -6 12 12"
        >
          <path d="M0 -5L5 0L0 5L-5 0Z" /></svg
        >You</span
      >
    {/if}
  </div>
{/if}

<style>
  .hsteps {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: var(--sp-1);
  }
  .hsteps > span {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    text-align: center;
    font-size: var(--fs-xs);
    line-height: 1.25;
    color: var(--text-muted);
    font-weight: var(--fw-medium);
  }
  .you {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    height: 18px;
    margin-bottom: 2px;
  }
  .you path {
    fill: var(--you);
    stroke: var(--you-ring);
    stroke-width: 2;
  }
  .you-key path {
    fill: var(--you);
  }
  .blk {
    display: block;
    width: 100%;
    height: 14px;
    border-radius: var(--r-sm);
    background: var(--surface-2);
    border: 1px solid var(--border-strong);
  }
  .hsteps > span:first-child .blk {
    border-radius: var(--r-full) var(--r-sm) var(--r-sm) var(--r-full);
  }
  .hsteps > span:last-child .blk {
    border-radius: var(--r-sm) var(--r-full) var(--r-full) var(--r-sm);
  }
  .rg .blk {
    background: color-mix(in srgb, var(--accent) 38%, var(--surface));
    border: 2px solid var(--accent);
  }
  .hsteps > .cur {
    color: var(--text);
    font-weight: var(--fw-bold);
  }
  .cur .blk {
    background: var(--accent);
    border-color: var(--accent);
    height: 22px;
    margin: -4px 0;
  }
  .sl {
    min-height: 2.5em;
  }
  .none .blk {
    background: transparent;
    border-style: dashed;
  }
  .hkey {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-4);
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  .hkey span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .sw {
    display: inline-block;
    width: 18px;
    height: 10px;
    border-radius: 3px;
    border: 1px solid var(--accent);
  }
  .sw.solid {
    background: var(--accent);
  }
  .sw.pale {
    border-width: 2px;
    background: color-mix(in srgb, var(--accent) 38%, var(--surface));
  }
  /* narrow: only the estimate's step is named. Its name may run past its own column, so it is not broken mid-word */
  @media (max-width: 479px) {
    .sl {
      display: none;
    }
    .cur .sl {
      display: block;
    }
  }
</style>
