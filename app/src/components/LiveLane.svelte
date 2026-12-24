<script lang="ts">
  // A further measure under pitch (resonance, weight, breathiness). Rendered only for a measure whose availability flag is
  // on (lib/livemeasures.ts). Weight and breathiness are read against your own usual and carry no target, so their pill is
  // neutral. Resonance is a dot per vowel (LiveDots.svelte), with no reading of its own.
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import Waves from '@lucide/svelte/icons/waves';
  import Scale from '@lucide/svelte/icons/scale';
  import Wind from '@lucide/svelte/icons/wind';
  import UserRound from '@lucide/svelte/icons/user-round';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import Equal from '@lucide/svelte/icons/equal';
  import Gauge from '@lucide/svelte/icons/gauge';
  import Ear from '@lucide/svelte/icons/ear';
  import LiveDots from './LiveDots.svelte';
  import type { ComponentProps } from 'svelte';
  import { MEASURES, type MeasureId } from '../lib/livemeasures';
  import { BASELINE_N, type OwnState, type Verdict } from '../lib/liveown';

  let {
    id,
    dots,
    needsWords = false,
    state: st = 'none',
    pos = null,
    verdict = null,
  }: {
    id: Exclude<MeasureId, 'pitch'>;
    /** The resonance lane's drawing. */
    dots?: ComponentProps<typeof LiveDots>;
    /** Resonance: a long voice without a vowel to measure. */
    needsWords?: boolean;
    state?: OwnState;
    pos?: number | null;
    verdict?: Verdict | null;
  } = $props();
  const m = $derived(MEASURES[id]);
  const Icon = $derived(
    { pitch: AudioLines, resonance: Waves, weight: Scale, breathiness: Wind }[
      id
    ],
  );
  const USUAL: [number, number] = [0.35, 0.65];
  // Drawn at its own width in px (viewBox = box), 36 px tall with a 24 px strip and 12 px text, as the mockup's strip; a fixed
  // viewBox would scale the strip and its text with the card's width.
  let w = $state(300);
  const W = $derived(Math.max(60, Math.round(w)));
  const x = (v: number) => 4 + v * (W - 8);
  const VERDICT = {
    higher: { Ic: ArrowUp, t: 'Higher' },
    lower: { Ic: ArrowDown, t: 'Lower' },
    usual: { Ic: Equal, t: 'Usual' },
  };
  const pill = $derived(
    st === 'noisy'
      ? { Ic: Gauge, t: 'Too noisy' }
      : st === 'reading' && verdict
        ? VERDICT[verdict]
        : null,
  );
  const at = $derived(st === 'reading' ? pos : null);
  const label = $derived(
    st === 'needbase'
      ? `${m.name}: needs ${BASELINE_N} takes`
      : st === 'noisy'
        ? `${m.name}: too noisy`
        : pill
          ? `${m.name}: ${pill.t.toLowerCase()}`
          : `${m.name}, no reading`,
  );
</script>

<div
  class="lane"
  class:attached={!m.own}
  data-testid="lane-{id}"
  data-state={m.own ? st : needsWords ? 'needswords' : 'dots'}
>
  <div class="hd">
    <span class="ico"><Icon size={20} aria-hidden="true" /></span
    ><b>{m.name}</b>
    {#if m.own}
      <span class="own"
        ><UserRound size={14} aria-hidden="true" /><span class="t"
          >vs you</span
        ></span
      >
    {/if}
    <span class="slot" aria-hidden="true">
      {#if !m.own}
        {#if needsWords}
          <span class="pillx neu" data-testid="lane-pill-{id}"
            ><Ear size={16} aria-hidden="true" />Needs words</span
          >
        {:else}
          <span class="key"
            ><ArrowUp size={14} aria-hidden="true" />Brighter</span
          >
        {/if}
      {:else if pill}
        <span class="pillx neu" data-testid="lane-pill-{id}"
          ><pill.Ic size={16} aria-hidden="true" />{pill.t}</span
        >
      {:else if st === 'needbase'}
        <span class="pillx neu" data-testid="lane-pill-{id}"
          >Needs {BASELINE_N} takes</span
        >
      {:else}
        <span class="pillx ph" aria-hidden="true"></span>
      {/if}
    </span>
  </div>
  {#if !m.own}
    {#if dots}
      <LiveDots {...dots} />
    {/if}
  {:else}
    <div class="strip" bind:clientWidth={w}>
      <svg
        viewBox="0 0 {W} 36"
        width={W}
        height="36"
        role="img"
        aria-label={label}
      >
        <rect
          x="4"
          y="4"
          width={W - 8}
          height="24"
          rx="4"
          fill="var(--surface-2)"
        />
        {#if st !== 'needbase'}
          <rect
            x={x(USUAL[0])}
            y="4"
            width={x(USUAL[1]) - x(USUAL[0])}
            height="24"
            fill="var(--accent-soft)"
            stroke="var(--accent-data)"
            stroke-width="2"
          />
          <text x={x(USUAL[0]) + 6} y="20">Usual</text>
        {/if}
        {#if at !== null}
          <path
            d="M{x(at)} 3l6 13l-6 13l-6 -13z"
            fill="var(--you)"
            stroke="var(--you-ring)"
            stroke-width="2"
            stroke-linejoin="round"
          />
        {/if}
      </svg>
    </div>
  {/if}
</div>

<style>
  .lane {
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    border-top: 1px solid var(--border);
    padding-top: var(--sp-3);
    margin-top: var(--sp-2);
  }
  /* the dots belong to the pitch trace above: they share its time axis, so no rule between them */
  .lane.attached {
    border-top: 0;
    padding-top: 0;
    margin-top: 0;
  }
  .hd {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: 36px;
  }
  .ico {
    display: grid;
    color: var(--text-muted);
  }
  .own {
    display: inline-flex;
    flex-shrink: 0;
    white-space: nowrap;
    align-items: center;
    gap: var(--sp-1);
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  .slot {
    margin-left: auto;
    display: flex;
    min-width: 0;
  }
  .pillx {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-icon);
    height: 32px;
    min-width: 0;
    white-space: nowrap;
    padding: 0 var(--sp-3);
    border-radius: var(--r-full);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    background: var(--surface-2);
    color: var(--text);
  }
  .pillx.neu {
    background: var(--surface-2);
    color: var(--text);
  }
  .pillx.ph {
    background: transparent;
  }
  .key {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    height: 32px;
    font-size: var(--fs-sm);
    color: var(--text-muted);
    white-space: nowrap;
  }
  .strip {
    min-width: 0;
  }
  .own :global(svg) {
    flex-shrink: 0;
  }
  /* Narrow cards (a 320 px phone): the header stays one line; "vs you" is left to its icon and screen readers, the gaps and the
     pill's padding tighten. */
  @container (max-width: 290px) {
    .hd {
      gap: var(--sp-icon);
    }
    .own .t {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .pillx {
      padding: 0 var(--sp-2);
    }
  }
  svg {
    display: block;
    height: 36px;
  }
  text {
    font-family: var(--font-sans);
    font-size: 12px;
    font-weight: var(--fw-semibold);
    fill: var(--text);
  }
  :global([data-large-text]) .hd {
    flex-wrap: wrap;
  }
</style>
