<script lang="ts">
  // A further measure under pitch (resonance, weight, breathiness). Rendered only for a measure whose availability flag is
  // on (lib/livemeasures.ts); `value` is its reading, null while there is none. Weight and breathiness are read against
  // your own usual and carry no target, so their pill is neutral.
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import Waves from '@lucide/svelte/icons/waves';
  import Scale from '@lucide/svelte/icons/scale';
  import Wind from '@lucide/svelte/icons/wind';
  import UserRound from '@lucide/svelte/icons/user-round';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import Equal from '@lucide/svelte/icons/equal';
  import Gauge from '@lucide/svelte/icons/gauge';
  import { MEASURES, type MeasureId } from '../lib/livemeasures';
  import { BASELINE_N, type OwnState, type Verdict } from '../lib/liveown';

  let {
    id,
    value = null,
    state = 'none',
    pos = null,
    verdict = null,
  }: { id: Exclude<MeasureId, 'pitch'>; value?: number | null; state?: OwnState; pos?: number | null; verdict?: Verdict | null } = $props();
  const m = $derived(MEASURES[id]);
  const Icon = $derived({ pitch: AudioLines, resonance: Waves, weight: Scale, breathiness: Wind }[id]);
  const USUAL: [number, number] = [0.35, 0.65];
  const VERDICT = {
    higher: { Ic: ArrowUp, t: 'Higher' },
    lower: { Ic: ArrowDown, t: 'Lower' },
    usual: { Ic: Equal, t: 'Usual' },
  };
  const pill = $derived(!m.own ? null : state === 'noisy' ? { Ic: Gauge, t: 'Too noisy' } : state === 'reading' && verdict ? VERDICT[verdict] : null);
  const at = $derived(m.own ? (state === 'reading' ? pos : null) : value === null ? null : (value - 80) / 42);
  const label = $derived(
    m.own
      ? state === 'needbase'
        ? `${m.name}: needs ${BASELINE_N} recordings`
        : state === 'noisy'
          ? `${m.name}: too noisy`
          : pill
            ? `${m.name}: ${pill.t.toLowerCase()}`
            : `${m.name}, no speech`
      : value === null
        ? `${m.name}, no reading`
        : `${m.name}: about ${Math.round(value)} percent`,
  );
</script>

<div class="lane" data-testid="lane-{id}" data-state={m.own ? state : value === null ? 'none' : 'reading'}>
  <div class="hd">
    <span class="ico"><Icon size={20} aria-hidden="true" /></span><b>{m.name}</b>
    {#if m.own}<span class="own"><UserRound size={14} aria-hidden="true" />vs you</span>{/if}
    <span class="slot">
      {#if pill}<span class="pillx neu" data-testid="lane-pill-{id}"><pill.Ic size={16} aria-hidden="true" />{pill.t}</span>
      {:else if m.own && state === 'needbase'}<span class="pillx neu" data-testid="lane-pill-{id}">Needs {BASELINE_N} takes</span>
      {:else}<span class="pillx ph" aria-hidden="true"></span>{/if}
    </span>
  </div>
  <svg viewBox="0 0 300 36" role="img" aria-label={label}>
    <rect x="4" y="4" width="292" height="24" rx="4" fill="var(--surface-2)" />
    {#if m.own && state !== 'needbase'}
      <rect x={4 + USUAL[0] * 292} y="4" width={(USUAL[1] - USUAL[0]) * 292} height="24" fill="var(--accent-soft)" stroke="var(--accent-data)" stroke-width="2" />
      <text x={4 + USUAL[0] * 292 + 6} y="20">Usual</text>
    {/if}
    {#if at !== null}
      <path d="M{4 + at * 292} 3l6 13l-6 13l-6 -13z" fill="var(--you)" stroke="var(--you-ring)" stroke-width="2" stroke-linejoin="round" />
    {/if}
  </svg>
</div>

<style>
  .lane {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    border-top: 1px solid var(--border);
    padding-top: var(--sp-3);
    margin-top: var(--sp-2);
  }
  .hd {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    height: 36px;
  }
  .ico {
    display: grid;
    color: var(--text-muted);
  }
  .own {
    display: inline-flex;
    align-items: center;
    gap: 4px;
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
    gap: 6px;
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
  .pillx.ph {
    background: transparent;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  text {
    font-family: var(--font-sans);
    font-size: 12px;
    font-weight: 600;
    fill: var(--text);
  }
</style>
