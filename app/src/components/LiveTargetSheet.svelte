<script lang="ts">
  // The target sheet (design: docs/design/mockups/live-target.html): your goal, three presets, Custom or no target. Edits a
  // draft; "Use" hands it back and the close button drops it. Choosing here never changes the saved goal.
  import { untrack } from 'svelte';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import Target from '@lucide/svelte/icons/target';
  import Compass from '@lucide/svelte/icons/compass';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Axis from '../design/Axis.svelte';
  import BandDefs from '../design/BandDefs.svelte';
  import Card from '../design/Card.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Choice from '../design/Choice.svelte';
  import Collapsible from '../design/Collapsible.svelte';
  import Mark from '../design/Mark.svelte';
  import NumberField from '../design/NumberField.svelte';
  import RangeSlider from '../design/RangeSlider.svelte';
  import Segmented from '../design/Segmented.svelte';
  import TargetBand from '../design/TargetBand.svelte';
  import Trace from '../design/Trace.svelte';
  import type { Goal } from '../lib/goal';
  import {
    DEFAULT_CUSTOM,
    goalTarget,
    PITCH_PRESETS,
    PRESET_IDS,
    PRESET_NAME,
    PRESET_SHORT,
    PRESET_TICKS,
    type PresetId,
    resolvePitch,
    type CustomAim,
    type CustomPitch,
    type TargetChoice,
  } from '../lib/livetarget';

  let {
    choice,
    goal,
    startHz,
    axis,
    ontarget,
  }: {
    choice: TargetChoice;
    goal: Goal | null;
    startHz: number | null;
    axis: [number, number];
    ontarget: (c: TargetChoice) => void;
  } = $props();

  type Key = 'goal' | 'masc' | 'andro' | 'fem' | 'none' | 'custom';
  const keyOf = (c: TargetChoice): Key => (c.kind === 'preset' ? c.id : c.kind);
  let custom = $state<CustomPitch>(
    untrack(() =>
      choice.kind === 'custom' ? { ...choice.pitch } : { ...DEFAULT_CUSTOM },
    ),
  );
  const key = $derived(keyOf(choice));
  const hasGoal = $derived(goalTarget(goal, startHz) !== null);
  const target = $derived(resolvePitch(choice, goal, startHz));
  const goalIcon = $derived(
    goal?.obj?.f0.o === 'raise'
      ? ArrowUp
      : goal?.obj?.f0.o === 'lower'
        ? ArrowDown
        : Target,
  );

  const pick = (k: Key) => {
    if (k === 'goal') ontarget({ kind: 'goal' });
    else if (k === 'none') ontarget({ kind: 'none' });
    else if (k === 'custom') ontarget({ kind: 'custom', pitch: custom });
    else ontarget({ kind: 'preset', id: k });
  };
  const setCustom = (p: Partial<CustomPitch>) => {
    custom = { ...custom, ...p };
    ontarget({ kind: 'custom', pitch: custom });
  };
  const keys = $derived<Key[]>([
    ...(hasGoal ? (['goal'] as const) : []),
    'masc',
    'andro',
    'fem',
    'none',
    'custom',
  ]);
  const NAME: Record<Key, string> = {
    ...PRESET_NAME,
    goal: 'Your goal',
    none: 'No target',
    custom: 'Custom',
  };
  const AIMS = (
    [
      ['raise', 'Raise'],
      ['lower', 'Lower'],
      ['keep', 'Keep'],
      ['range', 'Range'],
      ['off', 'Off'],
    ] satisfies [CustomAim, string][]
  ).map(([id, label]) => ({ id, label, testid: `aim-${id}` }));

  let W = $state(320);
  const lg = Math.log;
  const sx = (v: number) =>
    4 +
    ((lg(Math.min(axis[1], Math.max(axis[0], v))) - lg(axis[0])) /
      (lg(axis[1]) - lg(axis[0]))) *
      (W - 8);
  const fromX = (px: number) =>
    Math.round(
      Math.exp(
        lg(axis[0]) + ((px - 4) / (W - 8)) * (lg(axis[1]) - lg(axis[0])),
      ),
    );
  const clampLo = (v: number) => Math.max(axis[0], Math.min(v, custom.hi - 1));
  const clampHi = (v: number) => Math.min(axis[1], Math.max(v, custom.lo + 1));
  const share = (v: number) => sx(v) / W;
  const move = (end: string, v: number) =>
    setCustom(end === 'lo' ? { lo: clampLo(v) } : { hi: clampHi(v) });
  const typed = (end: 'lo' | 'hi', v: number) => {
    const ok =
      v >= axis[0] &&
      v <= axis[1] &&
      (end === 'lo' ? v < custom.hi : v > custom.lo);
    if (ok)
      setCustom(end === 'lo' ? { lo: Math.round(v) } : { hi: Math.round(v) });
  };
  const showRange = $derived(key === 'custom' && custom.aim === 'range');
  const thumbs = $derived(
    showRange
      ? (
          [
            ['lo', 'Lowest pitch', custom.lo],
            ['hi', 'Highest pitch', custom.hi],
          ] as const
        ).map(([id, label, value]) => ({
          id,
          label,
          value,
          text: `${value} hertz`,
          testid: `handle-${id}`,
        }))
      : [],
  );
  const ticks = $derived(
    PRESET_TICKS.filter((v) => v >= axis[0] && v <= axis[1]),
  );
  const labelW = (k: PresetId) => PRESET_SHORT[k].length * 8 + 6;
  const labelHidden = (k: PresetId) => {
    const [lo] = PITCH_PRESETS[k];
    const from = sx(lo) + 6;
    const to = from + labelW(k);
    if (target.kind !== 'band' || target.preset) return false;
    return from < sx(target.hi) && to > sx(target.lo);
  };
  const startX = $derived(
    target.kind === 'above' || target.kind === 'below' ? sx(target.start) : 0,
  );
</script>

<Choice
  look="preset"
  aria-label="Target"
  options={keys.map((k) => ({ id: k, name: NAME[k], testid: `target-${k}` }))}
  value={key}
  onpick={pick}
>
  {#snippet picture({ id })}
    {#if id === 'none'}
      <span class="ic"><Compass size={16} aria-hidden="true" /></span>
    {:else if id === 'custom'}
      <span class="ic"><Pencil size={16} aria-hidden="true" /></span>
    {:else}
      <Mark kind="band" preset={id} block />
    {/if}
  {/snippet}
</Choice>

{#if key === 'goal' && goal}
  {@const GI = goalIcon}
  <div class="goalname">
    <span class="muted"><GI size={20} aria-hidden="true" /></span
    ><span class="sm">{goal.name}</span>
  </div>
{/if}

<Card as="section" aria-label="Ranges">
  <div class="ranges">
    <CardHead
      icon={AudioLines}
      title="Pitch"
      level={0}
      semi
      gap={0}
      tall={32}
      wrap={false}
    />
    {#if key === 'custom'}
      <Segmented
        radio
        fill
        label="Pitch: what to aim for"
        options={AIMS}
        value={custom.aim}
        onpick={(v) => setCustom({ aim: v as CustomAim })}
      />
    {/if}
    <RangeSlider
      look="knob"
      {thumbs}
      min={axis[0]}
      max={axis[1]}
      big={5}
      gap={1}
      y={14}
      position={share}
      valueAt={(s) => fromX(s * W)}
      onchange={move}
      data-testid="target-strip"
    >
      <div class="strip" bind:clientWidth={W}>
        <svg
          viewBox="0 0 {W} 52"
          role="img"
          aria-label="Pitch ranges, {target.kind === 'band' ? `target ${target.lo} to ${target.hi} hertz` : target.kind === 'none' ? 'no target' : `start ${target.start} hertz`}"
        >
          <BandDefs prefix="ts" />
          <Trace part="ground" x={4} y={4} width={W - 8} height="24" rx="4" />
          {#each PRESET_IDS as k (k)}
            {@const [lo, hi] = PITCH_PRESETS[k]}
            {@const sel = key === k}
            <TargetBand
              look="strip-preset"
              preset={k}
              chosen={sel}
              prefix="ts"
              data-band={k}
              data-sel={sel ? 1 : 0}
              x={sx(lo)}
              y={4}
              width={sx(hi) - sx(lo)}
              height={24}
            />
          {/each}
          {#if target.kind === 'above' || target.kind === 'below'}
            <TargetBand
              look="strip-side"
              x={target.kind === 'above' ? startX : 4}
              y={4}
              width={target.kind === 'above' ? W - 4 - startX : startX - 4}
              height={24}
            />
            <TargetBand look="strip-start" x={startX} y={2} height={28} />
          {:else if target.kind === 'band' && !target.preset}
            <TargetBand
              look="strip"
              open={showRange}
              x={sx(target.lo)}
              y={2}
              width={sx(target.hi) - sx(target.lo)}
              height={28}
            />
          {/if}
          {#each PRESET_IDS as k (k)}
            {@const [lo, hi] = PITCH_PRESETS[k]}
            {#if sx(hi) - sx(lo) >= 46 && !labelHidden(k)}
              <Axis part="note" fixed thin data-label={k} x={sx(lo) + 6} y="20"
                >{PRESET_SHORT[k]}</Axis
              >
            {/if}
          {/each}
          {#each ticks as t (t)}
            <Axis part="tick" fixed x={sx(t)} y="44" text-anchor="middle"
              >{t}</Axis
            >
          {/each}
        </svg>
      </div>
    </RangeSlider>
    {#if key === 'custom' && custom.aim === 'keep'}
      <div class="sm muted">
        {
          startHz
            ? `Near your usual, ${Math.round(startHz)} Hz ±1 semitone`
            : 'Needs a first recording'
        }
      </div>
    {:else if key === 'custom' && (custom.aim === 'raise' || custom.aim === 'lower')}
      <div class="sm muted">
        {
          startHz
            ? `${custom.aim === 'raise' ? 'Above' : 'Below'} your usual, ${Math.round(startHz)} Hz`
            : 'Needs a first recording'
        }
      </div>
    {/if}
    {#if showRange}
      <div class="vals">
        <NumberField
          label="Lowest pitch"
          unit="Hz"
          min={axis[0]}
          max={axis[1]}
          value={custom.lo}
          data-testid="input-lo"
          onchange={(v) => typed('lo', v)}
        />
        <span class="muted">to</span>
        <NumberField
          label="Highest pitch"
          unit="Hz"
          min={axis[0]}
          max={axis[1]}
          value={custom.hi}
          data-testid="input-hi"
          onchange={(v) => typed('hi', v)}
        />
      </div>
    {/if}
  </div>
</Card>

<Collapsible look="text" title="How ranges are set">
  <p class="muted how">
    Masculine and Feminine: the middle 80% of male- and female-labelled
    reference voices. Androgynous: the gap between them. They describe measures,
    not how you sound.
  </p>
</Collapsible>

<style>
  .ic {
    height: 12px;
    display: grid;
    align-items: center;
  }
  .goalname {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .goalname span:first-child {
    display: grid;
  }
  .ranges {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .strip svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .vals {
    display: flex;
    gap: var(--sp-2);
    align-items: center;
    flex-wrap: wrap;
  }
  .how {
    margin: 0;
  }
</style>
