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
  import IconBadge from '../design/IconBadge.svelte';
  import LevelMeter from '../design/LevelMeter.svelte';
  import Title from '../design/Title.svelte';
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
      <IconBadge icon={c.icon} name={fatal.reason} tone="warn" />
      <Title
        size="card"
        tabindex="-1"
        data-autofocus
        data-testid="not-saved-reason"
        >{c.head}</Title
      >
      <Badge kind="warn" icon={SaveOff}>Not saved</Badge>
      <span class="sr-only">Nothing from this take was saved.</span>
      {#if fatal.meter}
        {@const m = fatal.meter}
        <div class="amount">
          <LevelMeter
            level={m.value}
            need={m.need}
            amount={{ name: m.label, value: m.right }}
            label={m.sr}
            data-testid="not-saved-meter"
          />
        </div>
      {/if}
      <p class="fixline muted">{c.fix}</p>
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
  .fixline {
    margin: 0;
  }
  .amount {
    width: 100%;
    max-width: 280px;
  }
</style>
