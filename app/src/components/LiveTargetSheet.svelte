<script lang="ts">
  // The target sheet (design: docs/design/mockups/live-target.html): your goal, three presets, Custom or no target. Edits a
  // draft; "Use" hands it back and the close button drops it. Choosing here never changes the saved goal.
  import { tick, untrack } from 'svelte';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import Target from '@lucide/svelte/icons/target';
  import Compass from '@lucide/svelte/icons/compass';
  import Pencil from '@lucide/svelte/icons/pencil';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import LiveBandDefs from './LiveBandDefs.svelte';
  import LiveSwatch from './LiveSwatch.svelte';
  import { bandFill, bandStroke } from '../lib/livebands';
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
  function arrows(
    e: KeyboardEvent,
    list: string[],
    cur: string,
    set: (k: never) => void,
  ) {
    const d =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const next = list[(list.indexOf(cur) + d + list.length) % list.length];
    const group = (e.currentTarget as HTMLElement).closest(
      '[role="radiogroup"]',
    );
    set(next as never);
    void tick().then(() =>
      group?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus(),
    );
  }

  const AIMS: { id: CustomAim; label: string }[] = [
    { id: 'raise', label: 'Raise' },
    { id: 'lower', label: 'Lower' },
    { id: 'keep', label: 'Keep' },
    { id: 'range', label: 'Range' },
    { id: 'off', label: 'Off' },
  ];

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
  let strip: HTMLDivElement | undefined = $state();
  function drag(end: 'lo' | 'hi', e: PointerEvent) {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      const v = fromX(m.clientX - strip!.getBoundingClientRect().left);
      setCustom(end === 'lo' ? { lo: clampLo(v) } : { hi: clampHi(v) });
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  function step(end: 'lo' | 'hi', e: KeyboardEvent) {
    const d =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const k = e.shiftKey ? 5 : 1;
    setCustom(
      end === 'lo'
        ? { lo: clampLo(custom.lo + d * k) }
        : { hi: clampHi(custom.hi + d * k) },
    );
  }
  const typed = (end: 'lo' | 'hi', e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const v = Number(input.value);
    const ok =
      Number.isFinite(v) &&
      v >= axis[0] &&
      v <= axis[1] &&
      (end === 'lo' ? v < custom.hi : v > custom.lo);
    if (ok)
      setCustom(end === 'lo' ? { lo: Math.round(v) } : { hi: Math.round(v) });
    else input.value = String(end === 'lo' ? custom.lo : custom.hi);
  };
  const showRange = $derived(key === 'custom' && custom.aim === 'range');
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

<div class="opts" role="radiogroup" aria-label="Target">
  {#each keys as k (k)}
    <button
      type="button"
      class="pk"
      role="radio"
      aria-checked={key === k}
      tabindex={key === k ? 0 : -1}
      data-testid="target-{k}"
      onclick={() => pick(k)}
      onkeydown={(e) => arrows(e, keys, key, pick)}
    >
      {#if k === 'goal'}
        <LiveSwatch kind="goal" block />
      {:else if k === 'none'}
        <span class="ic"><Compass size={16} aria-hidden="true" /></span>
      {:else if k === 'custom'}
        <span class="ic"><Pencil size={16} aria-hidden="true" /></span>
      {:else}
        <LiveSwatch kind={k} block />
      {/if}
      <span class="t"
        >{
          k === 'goal'
            ? 'Your goal'
            : k === 'none'
              ? 'No target'
              : k === 'custom'
                ? 'Custom'
                : PRESET_NAME[k]

        }<span class="ck" aria-hidden="true"><CircleCheck size={18} /></span
      ></span>
    </button>
  {/each}
</div>

{#if key === 'goal' && goal}
  {@const GI = goalIcon}
  <div class="goalname">
    <span class="muted"><GI size={18} aria-hidden="true" /></span
    ><span class="sm">{goal.name}</span>
  </div>
{/if}

<section class="card" aria-label="Ranges">
  <div class="hd">
    <span class="ico"><AudioLines size={20} aria-hidden="true" /></span>Pitch
  </div>
  {#if key === 'custom'}
    <div class="obj" role="radiogroup" aria-label="Pitch: what to aim for">
      {#each AIMS as a (a.id)}
        <button
          type="button"
          role="radio"
          aria-checked={custom.aim === a.id}
          tabindex={custom.aim === a.id ? 0 : -1}
          data-testid="aim-{a.id}"
          onclick={() => setCustom({ aim: a.id })}
          onkeydown={
            (e) =>
              arrows(
                e,
                AIMS.map((x) => x.id),
                custom.aim,
                (v) => setCustom({ aim: v as CustomAim }),
              )
          }
        >
          {a.label}
        </button>
      {/each}
    </div>
  {/if}
  <div
    class="strip"
    bind:this={strip}
    bind:clientWidth={W}
    data-testid="target-strip"
  >
    <svg
      viewBox="0 0 {W} 52"
      role="img"
      aria-label="Pitch ranges, {target.kind === 'band' ? `target ${target.lo} to ${target.hi} hertz` : target.kind === 'none' ? 'no target' : `start ${target.start} hertz`}"
    >
      <LiveBandDefs prefix="ts" />
      <rect
        x="4"
        y="4"
        width={W - 8}
        height="24"
        rx="4"
        fill="var(--surface-2)"
      />
      {#each PRESET_IDS as k (k)}
        {@const [lo, hi] = PITCH_PRESETS[k]}
        {@const sel = key === k}
        <rect
          data-band={k}
          data-sel={sel ? 1 : 0}
          x={sx(lo)}
          y="4"
          width={sx(hi) - sx(lo)}
          height="24"
          fill={bandFill(k, sel, 'ts')}
          stroke={sel ? bandStroke(k) : undefined}
          stroke-width={sel ? 2 : undefined}
        />
      {/each}
      {#if target.kind === 'above' || target.kind === 'below'}
        <rect
          x={target.kind === 'above' ? startX : 4}
          y="4"
          width={target.kind === 'above' ? W - 4 - startX : startX - 4}
          height="24"
          fill="var(--accent-soft)"
          fill-opacity=".75"
        />
        <line
          x1={startX}
          x2={startX}
          y1="2"
          y2="30"
          stroke="var(--accent-data)"
          stroke-width="2"
          stroke-dasharray="4 3"
        />
      {:else if target.kind === 'band' && !target.preset}
        <rect
          x={sx(target.lo)}
          y="2"
          width={sx(target.hi) - sx(target.lo)}
          height="28"
          rx="3"
          fill="var(--accent-soft)"
          fill-opacity=".7"
          stroke="var(--accent-data)"
          stroke-width="2"
          stroke-dasharray={showRange ? '5 3' : undefined}
        />
      {/if}
      {#each PRESET_IDS as k (k)}
        {@const [lo, hi] = PITCH_PRESETS[k]}
        {#if sx(hi) - sx(lo) >= 46 && !labelHidden(k)}
          <text data-label={k} x={sx(lo) + 6} y="20" class="bl"
            >{PRESET_SHORT[k]}</text
          >
        {/if}
      {/each}
      {#each ticks as t (t)}
        <text x={sx(t)} y="44" text-anchor="middle">{t}</text>
      {/each}
    </svg>
    {#if showRange}
      {#each [['lo', 'Lowest pitch', custom.lo], ['hi', 'Highest pitch', custom.hi]] as [end, name, v] (end)}
        <button
          type="button"
          class="handle"
          role="slider"
          aria-label={name as string}
          aria-valuemin={axis[0]}
          aria-valuemax={axis[1]}
          aria-valuenow={v as number}
          aria-valuetext="{v} hertz"
          style="left:{sx(v as number)}px"
          data-testid="handle-{end}"
          onpointerdown={(e) => drag(end as 'lo' | 'hi', e)}
          onkeydown={(e) => step(end as 'lo' | 'hi', e)}
        >
          <span></span>
        </button>
      {/each}
    {/if}
  </div>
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
      <label class="numin"
        ><span class="sr-only">Lowest pitch</span
        ><input
          type="number"
          inputmode="numeric"
          min={axis[0]}
          max={axis[1]}
          data-testid="input-lo"
          value={custom.lo}
          onchange={(e) => typed('lo', e)}
        /><span class="u">Hz</span></label
      >
      <span class="muted">to</span>
      <label class="numin"
        ><span class="sr-only">Highest pitch</span
        ><input
          type="number"
          inputmode="numeric"
          min={axis[0]}
          max={axis[1]}
          data-testid="input-hi"
          value={custom.hi}
          onchange={(e) => typed('hi', e)}
        /><span class="u">Hz</span></label
      >
    </div>
  {/if}
</section>

<details class="how">
  <summary>
    How ranges are set<ChevronDown size={18} aria-hidden="true" />
  </summary>
  <p class="muted">
    Masculine and Feminine: the middle 80% of male- and female-labelled
    reference voices. Androgynous: the gap between them. They describe measures,
    not how you sound.
  </p>
</details>

<style>
  .opts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--sp-2);
  }
  @media (max-width: 459px) {
    .opts {
      /* two across; one when the text is too large for two */
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr));
    }
  }
  .pk {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    justify-content: center;
    min-height: 64px;
    padding: var(--sp-3);
    border-radius: var(--r-md);
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-align: left;
    cursor: pointer;
  }
  .pk:hover {
    background: var(--surface-2);
  }
  .pk:focus-visible,
  .obj button:focus-visible,
  .numin input:focus-visible,
  .how summary:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }
  .pk[aria-checked="true"] {
    border: 2px solid var(--accent);
    background: var(--accent-soft);
    padding: calc(var(--sp-3) - 1px);
  }
  .ic {
    height: 12px;
    display: grid;
    align-items: center;
  }
  .t {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-1);
  }
  .ck {
    display: none;
    color: var(--accent-link);
  }
  .pk[aria-checked="true"] .ck {
    display: grid;
  }
  .goalname {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .goalname span:first-child {
    display: grid;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .card:hover {
    transform: none;
    box-shadow: var(--elev-1);
  }
  .hd {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: 32px;
    font-weight: var(--fw-semibold);
  }
  .ico {
    display: grid;
    color: var(--text-muted);
  }
  .obj {
    display: flex;
    gap: 2px;
    padding: 3px;
    border-radius: var(--r-full);
    background: var(--surface-2);
  }
  .obj button {
    flex: 1;
    min-height: 44px;
    padding: 0 var(--sp-2);
    border: 0;
    border-radius: var(--r-full);
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-weight: var(--fw-medium);
    cursor: pointer;
  }
  .obj button[aria-checked="true"] {
    background: var(--surface);
    color: var(--text);
    box-shadow: var(--elev-1);
  }
  .strip {
    position: relative;
  }
  .strip svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .strip text {
    font-family: var(--font-sans);
    font-size: 12px;
    fill: var(--text-muted);
  }
  .strip text.bl {
    font-weight: var(--fw-semibold);
    fill: var(--text);
  }
  .strip text.bl {
    paint-order: stroke;
    stroke: var(--surface);
    stroke-width: 3px;
    stroke-linejoin: round;
  }
  .handle {
    position: absolute;
    top: -8px;
    width: 44px;
    height: 44px;
    margin-left: -22px;
    padding: 0;
    border: 0;
    background: transparent;
    display: grid;
    place-items: center;
    border-radius: var(--r-full);
    cursor: grab;
    touch-action: none;
  }
  .handle:focus-visible {
    outline: none;
  }
  .handle:focus-visible span {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }
  .handle span {
    width: 24px;
    height: 24px;
    border-radius: var(--r-full);
    background: var(--surface);
    border: 2.5px solid var(--accent);
  }
  .vals {
    display: flex;
    gap: var(--sp-2);
    align-items: center;
    flex-wrap: wrap;
  }
  .numin {
    position: relative;
    display: inline-flex;
    align-items: center;
  }
  .numin input {
    box-sizing: border-box;
    width: 104px;
    min-height: 44px;
    padding: 0 40px 0 var(--sp-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-variant-numeric: tabular-nums;
    -moz-appearance: textfield;
    appearance: textfield;
  }
  .numin input:focus {
    border-color: var(--accent);
  }
  .numin input::-webkit-outer-spin-button,
  .numin input::-webkit-inner-spin-button {
    appearance: none;
    margin: 0;
  }
  .u {
    position: absolute;
    right: var(--sp-3);
    color: var(--text-muted);
    pointer-events: none;
  }
  .how summary {
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    list-style: none;
    cursor: pointer;
    font-weight: var(--fw-semibold);
  }
  .how summary::-webkit-details-marker {
    display: none;
  }
  .how[open] summary :global(svg) {
    transform: rotate(180deg);
  }
  .how p {
    margin: 0;
  }
  .sm {
    font-size: var(--fs-sm);
  }
</style>
