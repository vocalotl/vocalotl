<script lang="ts">
  // One part of the goal in the editor: its name, what to do with it (Ignore, Keep, Raise, Lower, Target) and the part on
  // its own axis. Mockup: docs/design/mockups/goal-edit.html.
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import TrendingUp from '@lucide/svelte/icons/trending-up';
  import Activity from '@lucide/svelte/icons/activity';
  import Waves from '@lucide/svelte/icons/waves';
  import Star from '@lucide/svelte/icons/star';
  import Button from '../design/Button.svelte';
  import IconBadge from '../design/IconBadge.svelte';
  import NumberField from '../design/NumberField.svelte';
  import Segmented from '../design/Segmented.svelte';
  import GoalStrip from './GoalStrip.svelte';
  import { AIMS, PARTS, fmtPart, fromShown, unitOf, type AimId, type Objective, type PartId } from '../lib/goal';

  let {
    part,
    obj,
    base,
    now,
    ci = null,
    baseCi = null,
    hasFavs = false,
    onaim,
    onband,
    onfavs,
  }: {
    part: PartId;
    obj: Objective;
    base: number | null;
    now: number | null;
    ci?: [number, number] | null;
    baseCi?: [number, number] | null;
    /** Favourite voices exist for this part: "Use my favourite voices" is offered. */
    hasFavs?: boolean;
    onaim: (a: AimId) => void;
    onband: (lo: number, hi: number) => void;
    onfavs: () => void;
  } = $props();

  const meta = $derived(PARTS[part]);
  const ICONS = { 'audio-lines': AudioLines, 'trending-up': TrendingUp, activity: Activity, waves: Waves };
  const Icon = $derived(ICONS[meta.icon]);
  const u = $derived(unitOf(meta));
  const f = (v: number) => `${fmtPart(meta, v)}${u ? ' ' + u : ''}`;

  // a typed end is taken when the two stay in order
  function typed(end: 'lo' | 'hi', n: number) {
    if (obj.o !== 'target') return;
    const lo = end === 'lo' ? n : Number(fmtPart(meta, obj.lo));
    const hi = end === 'hi' ? n : Number(fmtPart(meta, obj.hi));
    if (lo > 0 && hi > lo) onband(fromShown(meta, lo), fromShown(meta, hi));
  }
  const shownStep = $derived(Number((meta.step * meta.k).toFixed(meta.dec)));
</script>

<div class="g-cue" data-testid="cue-{part}">
  <div class="nm">
    <IconBadge icon={Icon} name={meta.icon} tile="quiet" />
    <div>
      <b class:muted={obj.o === 'ignore'}>{meta.name}</b><span class="xs muted"
        >{meta.help}</span
      >
    </div>
  </div>
  <div class="ctl">
    <Segmented
      radio
      fill
      label="{meta.name}: what to aim for"
      options={AIMS.map((a) => ({
        id: a.id,
        label: a.label,
        testid: `aim-${part}-${a.id}`,
      }))}
      value={obj.o}
      onpick={(id) => onaim(id as AimId)}
    />
    {#if obj.o === 'ignore'}
      <div class="xs muted">Still measured.</div>
    {:else}
      {#if obj.o === 'raise' || obj.o === 'lower' || obj.o === 'keep'}
        {#if base !== null}
          <div class="sm">
            <span class="muted"
              >{obj.o === 'keep'
                ? 'Stay near'
                : obj.o === 'raise'
                  ? 'Higher than'
                  : 'Lower than'}</span
            >
            <b class="num">{f(base)}</b>
          </div>
        {/if}
      {/if}
      <GoalStrip
        {part}
        {obj}
        {base}
        {now}
        {ci}
        {baseCi}
        labels={obj.o === 'target'}
        editable={obj.o === 'target'}
        {onband}
      />
      {#if obj.o === 'target'}
        <div class="vals sm">
          <span class="muted">From</span>
          <NumberField
            label="{meta.name} target, from"
            unit={u}
            step={shownStep}
            value={fmtPart(meta, obj.lo)}
            onchange={(n) => typed('lo', n)}
            data-testid="num-{part}-lo"
          />
          <span class="muted">to</span>
          <NumberField
            label="{meta.name} target, to"
            unit={u}
            step={shownStep}
            value={fmtPart(meta, obj.hi)}
            onchange={(n) => typed('hi', n)}
            data-testid="num-{part}-hi"
          />
          {#if hasFavs}
            <Button
              variant="ghost"
              onclick={onfavs}
              data-testid="use-favs-{part}"
              ><Star size={16} aria-hidden="true" />Use my favourite voices</Button
            >
          {/if}
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .g-cue {
    display: grid;
    grid-template-columns: 12.5rem minmax(0, 1fr);
    gap: var(--sp-3) var(--sp-5);
    padding: var(--sp-4) 0;
    align-items: start;
  }
  .nm {
    display: flex;
    gap: var(--sp-3);
    align-items: flex-start;
  }
  .nm b {
    display: block;
  }
  .ctl {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  .vals {
    display: flex;
    gap: var(--sp-2);
    align-items: center;
    flex-wrap: wrap;
  }
  @media (max-width: 639px) {
    .g-cue {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--sp-3);
    }
  }
</style>
