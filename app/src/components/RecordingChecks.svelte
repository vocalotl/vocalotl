<script lang="ts">
  // The recording checks of a session, folded: one tile per check, then what was found and how to fix it.
  import { tick } from 'svelte';
  import type { Flag } from '../lib/quality';
  import type { CheckSummary } from '../lib/sessionview';
  import Badge from '../design/Badge.svelte';
  import CheckTiles from '../design/CheckTiles.svelte';
  import Notice from '../design/Notice.svelte';
  import Collapsible from '../design/Collapsible.svelte';
  import Activity from '@lucide/svelte/icons/activity';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import AudioWaveform from '@lucide/svelte/icons/audio-waveform';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Info from '@lucide/svelte/icons/info';
  import MicOff from '@lucide/svelte/icons/mic-off';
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

{#snippet notes()}
  {#if checks.notes > 0}
    <Badge kind="warn"
      >{checks.notes} {checks.notes === 1 ? 'note' : 'notes'}</Badge
    >
  {/if}
{/snippet}

<Collapsible
  title="Recording checks"
  icon={checks.attention ? TriangleAlert : CircleCheck}
  tone={checks.attention ? 'warn' : 'ok'}
  after={notes}
  id="checks-panel"
  bind:open
  bind:el={panel}
  data-testid="checks"
>
  <CheckTiles
    tiles={checks.tiles.map((t) => ({
      ...t,
      icon: TILE_ICON[t.id as keyof typeof TILE_ICON],
    }))}
  />
  {#each flags as f (f.id)}
    <Notice icon={Info} data-testid="flag-{f.id}">
      <b>{f.title}</b>
      {#if f.fix}
        <span class="muted"> {f.fix}</span>
      {/if}
      {#if f.effect}
        <Collapsible look="line" title="Why">
          <span class="muted">{f.effect}</span>
        </Collapsible>
      {/if}
    </Notice>
  {/each}
</Collapsible>
