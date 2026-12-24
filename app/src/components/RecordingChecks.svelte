<script lang="ts">
  // The recording checks of a session, folded: one tile per check, then what was found and how to fix it.
  import { tick } from 'svelte';
  import type { Flag } from '../lib/quality';
  import type { CheckSummary } from '../lib/sessionview';
  import Badge from '../design/Badge.svelte';
  import Activity from '@lucide/svelte/icons/activity';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import AudioWaveform from '@lucide/svelte/icons/audio-waveform';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Info from '@lucide/svelte/icons/info';
  import MicOff from '@lucide/svelte/icons/mic-off';
  import Minus from '@lucide/svelte/icons/minus';
  import SlidersVertical from '@lucide/svelte/icons/sliders-vertical';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import Volume2 from '@lucide/svelte/icons/volume-2';
  import Waves from '@lucide/svelte/icons/waves';

  let {
    checks,
    flags,
    open = $bindable(false),
  }: { checks: CheckSummary; flags: Flag[]; open?: boolean } = $props();

  const TILE_ICON = {
    level: Volume2,
    clipping: Activity,
    noise: AudioWaveform,
    gate: MicOff,
    agc: SlidersVertical,
    band: Waves,
    isolation: Smartphone,
    creaky: AudioLines,
  } as const;

  let panel: HTMLElement | undefined = $state();
  /// Open or close from outside the panel (the chip in the page header): opened, it is brought into view.
  export async function toggle() {
    open = !open;
    if (!open) return;
    await tick();
    panel?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }
</script>

<details
  class="disc"
  id="checks-panel"
  bind:open
  bind:this={panel}
  data-testid="checks"
>
  <summary>
    {#if checks.attention}
      <TriangleAlert size={20} aria-hidden="true" class="tw" />
    {:else}
      <CircleCheck size={20} aria-hidden="true" class="tok" />
    {/if}
    Recording checks
    {#if checks.notes > 0}
      <Badge kind="warn"
        >{checks.notes} {checks.notes === 1 ? 'note' : 'notes'}</Badge
      >
    {/if}
    <span class="chev"><ChevronDown size={20} aria-hidden="true" /></span>
  </summary>
  <div class="body">
    <ul class="checks">
      {#each checks.tiles as t (t.id)}
        {@const Ic = TILE_ICON[t.id as keyof typeof TILE_ICON]}
        <li class="chk {t.status}" data-testid="check-{t.id}">
          <Ic size={16} aria-hidden="true" />{t.label}
          <span class="s num">{t.value}</span>
          {#if t.status === 'ok'}
            <Check size={16} aria-hidden="true" class="tok" />
            <span class="sr-only">fine</span>
          {:else if t.status === 'warn'}
            <TriangleAlert size={16} aria-hidden="true" class="tw" />
            <span class="sr-only">needs a look</span>
          {:else}
            <Minus size={16} aria-hidden="true" />
          {/if}
        </li>
      {/each}
    </ul>
    {#each flags as f (f.id)}
      <div class="fix" data-testid="flag-{f.id}">
        <Info size={18} aria-hidden="true" class="tw" />
        <div>
          <b>{f.title}</b>
          {#if f.fix}
            <span class="muted"> {f.fix}</span>
          {/if}
          {#if f.effect}
            <details class="why small">
              <summary>Why</summary>
              <span class="muted">{f.effect}</span>
            </details>
          {/if}
        </div>
      </div>
    {/each}
  </div>
</details>

<style>
  .small {
    font-size: var(--fs-sm);
  }
  .disc :global(.tok) {
    color: var(--ok);
  }
  .disc :global(.tw) {
    color: var(--warn);
  }
  .disc {
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--surface);
  }
  .disc > summary {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3);
    row-gap: var(--sp-1);
    min-height: 52px;
    padding: var(--sp-2) var(--sp-4);
    border-radius: var(--r-lg);
    cursor: pointer;
    font-weight: var(--fw-semibold);
  }
  .disc > summary::-webkit-details-marker {
    display: none;
  }
  .disc > summary:hover {
    background: var(--surface-2);
  }
  .chev {
    display: inline-flex;
    margin-left: auto;
    color: var(--text-muted);
    transition: transform var(--dur-base) var(--ease-standard);
  }
  .disc[open] .chev {
    transform: rotate(180deg);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: 0 var(--sp-4) var(--sp-4);
  }
  .checks {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--sp-2);
  }
  .chk {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--surface-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .chk .s {
    margin-left: auto;
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  .chk.warn {
    background: var(--warn-soft);
  }
  .chk.skip {
    color: var(--text-muted);
  }
  .fix {
    display: flex;
    gap: var(--sp-3);
    align-items: flex-start;
    padding: var(--sp-3);
    border-left: 3px solid var(--warn);
    background: var(--surface-2);
    border-radius: 0 var(--r-sm) var(--r-sm) 0;
    font-size: var(--fs-sm);
  }
  .fix :global(.tw) {
    color: var(--warn);
    flex: none;
  }
  .why {
    display: block;
  }
  .why summary {
    cursor: pointer;
    color: var(--accent-link, var(--accent));
  }
  @media (max-width: 1100px) {
    .checks {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 639px) {
    .checks {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  :global([data-large-text]) .chk {
    flex-wrap: wrap;
  }
</style>
