<script lang="ts">
  // Live input level: a track with three zones (too quiet, good, too loud), a bar that eases toward the level (quick
  // up, slow down, like a studio meter) and a held peak tick. `level` is the position 0 to 1 (lib/level.ts meterPos).
  // The bar colour follows the verdict (muted, green, amber), never colour alone: the words are next to it. Role meter
  // for assistive technology; the value is rounded to 5% so it is not chatty. Under reduced motion the bar fades.
  // With `need` it is a finished take instead: the amount it reached against the amount needed, as a picture that
  // `label` puts into words.
  import {
    ZONE_GOOD_FROM,
    ZONE_LABEL,
    ZONE_LOUD_FROM,
    type Zone,
  } from '../lib/level';
  let {
    level,
    zone = 'good',
    label = 'Input level',
    thin = false,
    scale = false,
    caption,
    word,
    need,
    amount,
    ...rest
  }: {
    level: number;
    zone?: Zone;
    label?: string;
    thin?: boolean;
    /** The words under the three zones. */
    scale?: boolean;
    /** A word under the bar's left end, and `word` for the zone at the good one. */
    caption?: string;
    word?: string;
    /** 0 to 1, where the amount needed is. */
    need?: number;
    /** With `need`: what was measured and what it reached, as written. */
    amount?: { name: string; value: string };
    /** With `need`: attributes of the picture. */
    [k: string]: unknown;
  } = $props();
  const v = $derived(Math.min(1, Math.max(0, level)));
  let peak = $state(0);
  $effect(() => {
    if (v >= peak) {
      peak = v;
      return;
    }
    const t = setTimeout(() => (peak = Math.max(v, peak - 0.1)), 400);
    return () => clearTimeout(t);
  });
</script>

{#snippet bar()}
  <div
    class="meter"
    class:thin
    role="meter"
    aria-label={label}
    aria-valuemin="0"
    aria-valuemax="1"
    aria-valuenow={Math.round(v * 20) / 20}
    style:--good="{ZONE_GOOD_FROM * 100}%"
    style:--loud="{ZONE_LOUD_FROM * 100}%"
  >
    <div class="lvl {zone}" style:width="{v * 100}%"></div>
    <div class="peak" style:left="{peak * 100}%"></div>
  </div>
{/snippet}

{#if need !== undefined}
  <div {...rest} class="amount" role="img" aria-label={label}>
    {#if amount}
      <div class="top">
        <span>{amount.name}</span><b>{amount.value}</b>
      </div>
    {/if}
    <div class="track" aria-hidden="true">
      <span class="fill" style:width="{v * 100}%"></span>
      <span class="tick" style:left="{need * 100}%"></span>
    </div>
    <div class="need" aria-hidden="true">
      <span style:left="{need * 100}%">Needed</span>
    </div>
  </div>
{:else if scale || caption}
  <div class="said">
    {@render bar()}
    <div class="scale" aria-hidden="true">
      {#if caption}
        <span>{caption}</span>
        {#if word}
          <span class="zone {zone}">{word}</span>
        {/if}
      {:else}
        <span>{ZONE_LABEL.quiet}</span
        ><span class="zone good">{ZONE_LABEL.good}</span
        ><span>{ZONE_LABEL.loud}</span>
      {/if}
    </div>
  </div>
{:else}
  {@render bar()}
{/if}

<style>
  .said {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  /* the second word starts where the good zone does; large text takes what does not fit to a new line */
  .scale {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    column-gap: var(--sp-2);
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  .scale > :first-child {
    min-width: calc(52% - var(--sp-2) / 2);
  }
  .scale > :nth-child(2) {
    flex: 1 1 0;
  }
  .zone.good {
    color: var(--ok);
    font-weight: var(--fw-semibold);
  }
  .zone.loud,
  .zone.bit-loud {
    color: var(--warn);
    font-weight: var(--fw-semibold);
  }
  .amount {
    display: flex;
    flex-direction: column;
    gap: var(--sp-icon);
    text-align: left;
  }
  .top {
    display: flex;
    justify-content: space-between;
    font-size: var(--fs-xs);
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  .top b {
    color: var(--text);
    font-weight: var(--fw-semibold);
  }
  .track {
    position: relative;
    height: 10px;
    border-radius: var(--r-full);
    background: var(--surface-2);
    box-shadow: var(--edge-track);
  }
  .fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    border-radius: var(--r-full);
    background: var(--warn);
  }
  .tick {
    position: absolute;
    top: -5px;
    bottom: -5px;
    width: 2px;
    transform: translateX(-50%);
    background: var(--text);
  }
  .need {
    position: relative;
    height: 16px;
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  .need span {
    position: absolute;
    transform: translateX(-50%);
    white-space: nowrap;
  }
  .meter {
    position: relative;
    height: 16px;
    border-radius: var(--r-full);
    background: linear-gradient(
      to right,
      var(--surface-2) 0 var(--good),
      var(--ok-soft) var(--good) var(--loud),
      var(--warn-soft) var(--loud)
    );
    overflow: hidden;
  }
  .meter.thin {
    height: 10px;
  }
  .lvl {
    position: absolute;
    left: 0;
    top: 3px;
    bottom: 3px;
    border-radius: var(--r-full);
    background: var(--ok);
    transition:
      width var(--dur-fast) var(--ease-linear),
      background-color var(--dur-fast) var(--ease-standard);
  }
  .thin .lvl {
    top: 2px;
    bottom: 2px;
  }
  .lvl.quiet,
  .lvl.bit-quiet {
    background: var(--text-muted);
  }
  .lvl.loud,
  .lvl.bit-loud {
    background: var(--warn);
  }
  .peak {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 3px;
    margin-left: -3px;
    background: var(--text);
    transition: left var(--dur-slow) var(--ease-standard);
  }
</style>
