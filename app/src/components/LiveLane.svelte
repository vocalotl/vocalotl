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
  import Axis from '../design/Axis.svelte';
  import Badge from '../design/Badge.svelte';
  import CardHead from '../design/CardHead.svelte';
  import Divided from '../design/Divided.svelte';
  import Mark from '../design/Mark.svelte';
  import TargetBand from '../design/TargetBand.svelte';
  import Trace from '../design/Trace.svelte';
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
  <Divided first={m.own}>
    <div class="in">
      <div class="hd">
        <CardHead icon={Icon} title={m.name} level={0} gap={0} tall={36}>
          {#if m.own}
            <Badge quiet fold icon={UserRound} class="own">vs you</Badge>
          {/if}
          <span class="slot" aria-hidden="true">
            {#if !m.own}
              {#if needsWords}
                <Badge
                  large
                  icon={Ear}
                  class="said"
                  wrap
                  data-testid="lane-pill-{id}"
                  >Needs words</Badge
                >
              {:else}
                <Badge quiet large icon={ArrowUp}>Brighter</Badge>
              {/if}
            {:else if pill}
              <Badge
                large
                icon={pill.Ic}
                class="said"
                wrap
                data-testid="lane-pill-{id}"
                >{pill.t}</Badge
              >
            {:else if st === 'needbase'}
              <Badge large class="said" wrap data-testid="lane-pill-{id}"
                >Needs {BASELINE_N} takes</Badge
              >
            {:else}
              <span class="blank"></span>
            {/if}
          </span>
        </CardHead>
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
            <Trace part="ground" x={4} y={4} width={W - 8} height="24" rx="4" />
            {#if st !== 'needbase'}
              <TargetBand
                look="usual"
                x={x(USUAL[0])}
                y={4}
                width={x(USUAL[1]) - x(USUAL[0])}
                height={24}
              />
              <Axis part="name" fixed x={x(USUAL[0]) + 6} y="20">Usual</Axis>
            {/if}
            {#if at !== null}
              <Mark kind="you-tall" x={x(at)} y={3} />
            {/if}
          </svg>
        </div>
      {/if}
    </div>
  </Divided>
</div>

<style>
  .lane {
    container-type: inline-size;
    margin-top: var(--sp-2);
  }
  .in {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding-top: var(--sp-3);
  }
  /* the dots belong to the pitch trace above: they share its time axis, so no rule between them */
  .lane.attached {
    margin-top: 0;
  }
  .attached .in {
    padding-top: 0;
  }
  .slot {
    margin-left: auto;
    display: flex;
    min-width: 0;
  }
  .slot :global(.said) {
    justify-content: center;
  }
  .blank {
    height: 32px;
  }
  .strip {
    min-width: 0;
  }
  /* one line wherever the text leaves room for it */
  @container (min-width: 14rem) {
    .hd :global(.card-head) {
      flex-wrap: nowrap;
    }
  }
  /* Narrow cards (a 320 px phone): the header stays one line; "vs you" is left to its icon and screen readers, the gaps and the
     pill's padding tighten, and the pill takes a second line if a wide font still leaves it no room. */
  @container (max-width: 290px) {
    .hd :global(.card-head) {
      gap: var(--sp-1);
    }
    .slot :global(.said) {
      padding: 0 var(--sp-2);
    }
  }
  svg {
    display: block;
    height: 36px;
  }
</style>
