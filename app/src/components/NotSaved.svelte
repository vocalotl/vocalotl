<script lang="ts">
  // A take that failed a hard check (docs/design/bad-recordings.md; mockup docs/design/mockups/badrec.html): the reason as the
  // headline, a "Not saved" tag, one meter (where the take landed against what is needed), one fix line and Again. Nothing of
  // the take is stored or shown.
  import FileText from '@lucide/svelte/icons/file-text';
  import Timer from '@lucide/svelte/icons/timer';
  import VolumeX from '@lucide/svelte/icons/volume-x';
  import AudioWaveform from '@lucide/svelte/icons/audio-waveform';
  import MicOff from '@lucide/svelte/icons/mic-off';
  import SaveOff from '@lucide/svelte/icons/save-off';
  import Repeat from '@lucide/svelte/icons/repeat';
  import Badge from '../design/Badge.svelte';
  import Button from '../design/Button.svelte';
  import Card from '../design/Card.svelte';
  import type { Fatal, FatalReason } from '../lib/quality';

  let { fatal, onretake }: { fatal: Fatal; onretake: () => void } = $props();

  // Headline (2-3 words), icon and one fix line per reason.
  const COPY = {
    text: {
      icon: FileText,
      head: 'Didn’t match the text',
      fix: 'Read the words on screen.',
    },
    short: { icon: Timer, head: 'Too short', fix: 'Read to the end.' },
    quiet: {
      icon: VolumeX,
      head: 'Too quiet',
      fix: 'Hold the mic a hand’s width away.',
    },
    noise: {
      icon: AudioWaveform,
      head: 'Too noisy',
      fix: 'Find a quieter room.',
    },
    speech: {
      icon: MicOff,
      head: 'Not enough speech',
      fix: 'Read the passage aloud.',
    },
  } satisfies Record<FatalReason, { icon: unknown; head: string; fix: string }>;
  const c = $derived(COPY[fatal.reason]);
  const Icon = $derived(c.icon);
</script>

<div class="place">
  <Card
    as="section"
    pad="wide"
    aria-live="polite"
    data-testid="not-saved"
    data-reason={fatal.reason}
  >
    <div class="c">
      <span class="big" aria-hidden="true"><Icon size={34} /></span>
      <h1 class="h" tabindex="-1" data-autofocus data-testid="not-saved-reason">
        {c.head}
      </h1>
      <Badge kind="warn" icon={SaveOff}>Not saved</Badge>
      <span class="sr-only">Nothing from this take was saved.</span>
      {#if fatal.meter}
        {@const m = fatal.meter}
        <div
          class="meter"
          role="img"
          aria-label={m.sr}
          data-testid="not-saved-meter"
        >
          <div class="top">
            <span>{m.label}</span><b>{m.right}</b>
          </div>
          <div class="bar" aria-hidden="true">
            <span class="fill" style:width="{m.value * 100}%"></span>
            <span class="tick" style:left="{m.need * 100}%"></span>
          </div>
          <div class="need" aria-hidden="true">
            <span style:left="{m.need * 100}%">Needed</span>
          </div>
        </div>
      {/if}
      <p class="fixline">{c.fix}</p>
      <Button
        variant="primary"
        size="lg"
        icon={Repeat}
        onclick={onretake}
        data-testid="retake"
        >Again</Button
      >
    </div>
  </Card>
</div>

<style>
  .place {
    width: 100%;
    max-width: 420px;
    margin: var(--sp-8) auto 0;
  }
  .c {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-4);
    text-align: center;
  }
  .big {
    display: grid;
    place-items: center;
    width: 72px;
    height: 72px;
    border-radius: var(--r-full);
    background: var(--warn-soft);
    color: var(--warn);
  }
  .h {
    font-size: var(--fs-xl);
    font-weight: var(--fw-semibold);
    margin: 0;
  }
  .h:focus {
    outline: none;
  }
  .fixline {
    margin: 0;
    color: var(--text-muted);
  }
  /* Where this take landed (fill) against what is needed (tick). The track has an outline so the ends of the scale are visible. */
  .meter {
    width: 100%;
    max-width: 280px;
    display: flex;
    flex-direction: column;
    gap: var(--sp-icon);
  }
  .top {
    display: flex;
    justify-content: space-between;
    font-size: var(--fs-xs);
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  .top b {
    color: var(--text);
    font-weight: var(--fw-semibold);
  }
  .bar {
    position: relative;
    height: 10px;
    border-radius: var(--r-full);
    background: var(--surface-2);
    box-shadow: inset 0 0 0 1px var(--border-strong);
  }
  .fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    border-radius: var(--r-full);
    background: var(--warn);
  }
  .tick {
    position: absolute;
    top: -5px;
    bottom: -5px;
    width: 2px;
    margin-left: -1px;
    background: var(--text);
  }
  .need {
    position: relative;
    height: 16px;
    font-size: var(--fs-xs);
    color: var(--text-muted);
  }
  .need span {
    position: absolute;
    transform: translateX(-50%);
    white-space: nowrap;
  }
</style>
