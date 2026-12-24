<script lang="ts">
  // Focus-mode sound check (design: docs/design/mockups/soundcheck.html, shortened on the owner's word 2026-12-18:
  // no intro, 5 s, Skip, fewer words). Two stages: the take (quiet, "aaah", quiet, with the live level and Skip) and the
  // result (a one-or-two word state, the four check chips, the problems and their fixes). The take is judged by the
  // audio checks on the whole recording, so only the level has a live verdict.
  import Check from '@lucide/svelte/icons/check';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import MicOff from '@lucide/svelte/icons/mic-off';
  import Clock from '@lucide/svelte/icons/clock';
  import SkipForward from '@lucide/svelte/icons/skip-forward';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import Ear from '@lucide/svelte/icons/ear';
  import Repeat from '@lucide/svelte/icons/repeat';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Badge from '../design/Badge.svelte';
  import Card from '../design/Card.svelte';
  import Button from '../design/Button.svelte';
  import IconBadge from '../design/IconBadge.svelte';
  import LevelMeter from '../design/LevelMeter.svelte';
  import Phases from '../design/Phases.svelte';
  import Title from '../design/Title.svelte';
  import Findings from './Findings.svelte';
  import type { CheckReport } from '../lib/dsp';
  import { shownStatus, type Flag } from '../lib/quality';
  import {
    CHECK_S,
    ZONE_LABEL,
    checkPhase,
    phaseFrac,
    type Zone,
  } from '../lib/level';

  let {
    stage,
    elapsed = 0,
    pos = 0,
    zone = null,
    flags = [],
    blocked = false,
    report = null,
    onskip,
    onagain,
    oncontinue,
  }: {
    stage: 'checking' | 'result';
    elapsed?: number;
    pos?: number;
    zone?: Zone | null;
    flags?: Flag[];
    blocked?: boolean;
    report?: CheckReport | null;
    onskip: () => void;
    onagain: () => void;
    oncontinue: () => void;
  } = $props();

  const phase = $derived(checkPhase(elapsed));
  const HEAD = ['Quiet', 'Say “aaah”', 'Quiet'];
  // Quiet phases are meant to be quiet: the level is judged only while the vowel is held.
  const judged = $derived(phase === 1);
  const PHASES = [
    { name: 'Quiet', icon: Check },
    { name: '“aaah”', icon: AudioLines },
    { name: 'Quiet', icon: MicOff },
  ];

  type Verdict = 'ok' | 'bad' | 'skipped';
  interface Chip {
    key: string;
    verdict: Verdict;
    text: string;
    state: string;
  }
  function verdict(ids: string[]): Verdict {
    const fs = (report?.findings ?? []).filter((f) => ids.includes(f.id));
    if (fs.some((f) => shownStatus(f) === 'suspect')) return 'bad';
    if (fs.length && fs.every((f) => shownStatus(f) === 'inconclusive'))
      return 'skipped';
    return fs.length ? 'ok' : 'skipped';
  }
  // One word each; the icon and colour carry the verdict, the hidden state word serves screen readers.
  const TEXT: Record<string, string> = {
    level: 'Volume',
    clipping: 'Loudness',
    noise: 'Noise',
    mic: 'Mic',
    voice: 'Voice',
  };
  const STATE: Record<Verdict, string> = {
    ok: 'fine',
    bad: 'problem',
    skipped: 'not checked',
  };
  const GROUPS: Record<string, string[]> = {
    voice: ['voice-held'],
    level: ['level'],
    clipping: ['clipping'],
    noise: ['noise', 'hum'],
    mic: ['gate', 'agc-release', 'nr-hangover', 'bandlimit', 'voice-isolation'],
  };
  const chips = $derived<Chip[]>(
    Object.keys(GROUPS).map((key) => {
      let v: Verdict = verdict(GROUPS[key]);
      if (key === 'mic' && flags.some((f) => f.id === 'settings-ignored'))
        v = 'bad';
      return {
        key,
        verdict: v,
        text: key === 'voice' && v === 'bad' ? 'No voice' : TEXT[key],
        state: STATE[v],
      };
    }),
  );
  // Any chip with a problem, or a blocking one, is "Needs a look".
  const attention = $derived(blocked || chips.some((c) => c.verdict === 'bad'));
</script>

{#snippet chiplist()}
  <ul class="live" aria-label="Recording checks" data-testid="check-chips">
    {#each chips as c (c.key)}
      <li data-testid="chip-{c.key}" data-verdict={c.verdict}>
        <Badge
          large
          kind={
            c.verdict === 'ok'
              ? 'ok'
              : c.verdict === 'bad'
                ? 'warn'
                : 'neutral'
          }
          icon={c.verdict === 'skipped' ? Clock : undefined}
          >{c.text}<span class="sr-only">: {c.state}</span></Badge
        >
      </li>
    {/each}
  </ul>
{/snippet}

<div class="sc">
  {#if stage === 'checking'}
    <div class="hero">
      <IconBadge icon={Ear} name="ear" hero pulse />
      <Title size="hero" tabindex="-1" data-autofocus data-testid="phase"
        >{HEAD[phase]}</Title
      >
    </div>
    <p class="sr-only" role="status">{HEAD[phase]}</p>
    <Phases
      phases={PHASES}
      current={phase}
      fraction={phaseFrac(elapsed)}
      role="progressbar"
      aria-label="Sound check"
      aria-valuemin="0"
      aria-valuemax={CHECK_S}
      aria-valuenow={Math.round(elapsed)}
      aria-valuetext="{Math.round(elapsed)} of {CHECK_S} seconds"
    />
    <Card as="section" class="meter" aria-label="Input level">
      <div class="mrow">
        <b class="small">Level</b>
        {#if judged && zone}
          <Badge
            kind={
              zone === 'good'
                ? 'ok'
                : zone === 'loud' || zone === 'bit-loud'
                  ? 'warn'
                  : 'neutral'
            }
            icon={zone === 'good' ? Check : false}
            data-testid="zone"
            >{ZONE_LABEL[zone]}</Badge
          >
        {/if}
      </div>
      <LevelMeter level={pos} zone={zone ?? 'good'} scale />
    </Card>
    <div class="cta">
      <Button
        variant="ghost"
        icon={SkipForward}
        onclick={onskip}
        data-testid="skip-check"
        >Skip</Button
      >
    </div>
  {:else}
    <div class="hero">
      <IconBadge
        icon={attention ? TriangleAlert : CircleCheck}
        name="result"
        hero
      />
      <Title size="hero" tabindex="-1" data-autofocus data-testid="check-result"
        >{attention ? 'Needs a look' : 'All good'}</Title
      >
    </div>
    {@render chiplist()}
    {#if flags.length}
      <Findings {flags} caveat />
    {/if}
    <div class="cta">
      <Button icon={Repeat} variant="secondary" onclick={onagain}>Again</Button>
      <Button
        icon={ArrowRight}
        variant="primary"
        onclick={oncontinue}
        data-testid="continue"
        >Continue</Button
      >
    </div>
  {/if}
</div>

<style>
  .sc {
    display: flex;
    flex-direction: column;
    gap: var(--sp-6);
  }
  .hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: var(--sp-2);
  }
  .hero :global(.badge) {
    margin-bottom: var(--sp-4);
  }
  .sc > :global(.meter) {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .mrow {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 24px;
  }
  .live {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    /* four across; fewer when large text leaves them too little room */
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
    gap: var(--sp-2);
  }
  li {
    display: grid;
  }
  .cta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-3);
    justify-content: center;
  }
  @media (max-width: 639px) {
    .live {
      /* two across; one when the text is too large for two */
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
    }
    .sc {
      gap: var(--sp-5);
    }
  }
  @media (max-width: 1023px) and (min-width: 640px) {
    .live {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
