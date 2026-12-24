<script lang="ts">
  // "How this is measured" under a result.
  import type { PassageStats } from '../lib/analysis';
  import { describeQuality } from '../lib/describe';
  import Collapsible from '../design/Collapsible.svelte';
  import VoiceQualityHowBody from './VoiceQualityHowBody.svelte';
  import CircleHelp from '@lucide/svelte/icons/circle-help';
  import Gauge from '@lucide/svelte/icons/gauge';

  let {
    voices,
    passage,
  }: {
    /** Number of comparison voices. */
    voices: number;
    passage: PassageStats;
  } = $props();
</script>

<div data-testid="how-measured">
  <Collapsible title="How this is measured" icon={CircleHelp}>
    <h3>Pitch</h3>
    <p>
      The middle value of your voice while you read. The 95% range shows how
      sure the number is; p90 is the level your highest 10% of speech is above.
    </p>
    <h3>Resonance</h3>
    <p>
      The app finds each vowel in your reading and measures how it resonates,
      then compares it with typical values from the comparison voices. The
      number is the average ratio over all vowels; 100 % is the reference voice.
      Everything is done in your browser. Nothing is uploaded.
    </p>
    <p>
      The comparison voices are {voices} recordings from two public collections
      (LibriSpeech and VCTK). Female and Male are the labels those collections
      give. A person may describe themselves differently.
    </p>
    <h3>Weight and breathiness</h3>
    <div data-testid="vq-how"><VoiceQualityHowBody /></div>
    <h3>Recording</h3>
    <p>{describeQuality(passage)}</p>
    <p>The recording checks are still being tested and may change.</p>
    <p class="small">
      Voice clips: LibriSpeech (Panayotov et al., 2015) and VCTK (Yamagishi et
      al., University of Edinburgh), both
      <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
      Clips are loudness-normalised and re-encoded.
    </p>
    <a class="acc-link" href="#/accuracy"
      ><Gauge size={18} aria-hidden="true" />How accurate is it?</a
    >
  </Collapsible>
</div>

<style>
  .acc-link {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-icon);
    min-height: var(--touch);
    font-weight: var(--fw-semibold);
  }
  .small {
    font-size: var(--fs-sm);
  }
  [data-testid="how-measured"] :global(h3) {
    margin: var(--sp-3) 0 var(--sp-1);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
</style>
