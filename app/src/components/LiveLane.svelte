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
  import { MEASURES, type MeasureId } from '../lib/livemeasures';

  let { id, value = null }: { id: Exclude<MeasureId, 'pitch'>; value?: number | null } = $props();
  const m = $derived(MEASURES[id]);
  const Icon = $derived({ pitch: AudioLines, resonance: Waves, weight: Scale, breathiness: Wind }[id]);
  const USUAL: [number, number] = [0.35, 0.65];
  const pill = $derived(
    !m.own || value === null ? null : value > USUAL[1] ? { Ic: ArrowUp, t: 'Higher' } : value < USUAL[0] ? { Ic: ArrowDown, t: 'Lower' } : { Ic: Equal, t: 'Usual' },
  );
  const pos = $derived(m.own ? 4 + (value ?? 0) * 292 : 4 + (((value ?? 100) - 80) / 42) * 292);
</script>

<div class="lane" data-testid="lane-{id}">
  <div class="hd">
    <span class="ico"><Icon size={20} aria-hidden="true" /></span><b>{m.name}</b>
    {#if m.own}<span class="own"><UserRound size={14} aria-hidden="true" />vs you</span>{/if}
    <span class="slot">
      {#if pill}<span class="pillx neu"><pill.Ic size={16} aria-hidden="true" />{pill.t}</span>{:else}<span class="pillx ph" aria-hidden="true"></span>{/if}
    </span>
  </div>
  <svg viewBox="0 0 300 36" role="img" aria-label={value === null ? `${m.name}, no reading` : m.own ? `${m.name}: ${pill?.t.toLowerCase()}` : `${m.name}: about ${Math.round(value)} percent`}>
    <rect x="4" y="4" width="292" height="24" rx="4" fill="var(--surface-2)" />
    {#if m.own}
      <rect x={4 + USUAL[0] * 292} y="4" width={(USUAL[1] - USUAL[0]) * 292} height="24" fill="var(--accent-soft)" stroke="var(--accent-data)" stroke-width="2" />
      <text x={4 + USUAL[0] * 292 + 6} y="20">Usual</text>
    {/if}
    {#if value !== null}
      <path d="M{pos} 3l6 13l-6 13l-6 -13z" fill="var(--you)" stroke="var(--you-ring)" stroke-width="2" stroke-linejoin="round" />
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
    min-height: 32px;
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
  }
  .pillx {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 32px;
    min-width: 116px;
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
