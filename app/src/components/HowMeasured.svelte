<script lang="ts">
  // "How this is measured" under a result.
  import type { PassageStats } from '../lib/analysis';
  import { describeQuality } from '../lib/describe';
  import Collapsible from '../design/Collapsible.svelte';
  import Heading from '../design/Heading.svelte';
  import TextLink from '../design/TextLink.svelte';
  import VoiceQualityHowBody from './VoiceQualityHowBody.svelte';
  import CircleHelp from '@lucide/svelte/icons/circle-help';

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
    <Heading level={3} size="minor" class="part">Pitch</Heading>
    <p>
      The middle value of your voice while you read. The 95% range shows how
      sure the number is; p90 is the level your highest 10% of speech is above.
    </p>
    <Heading level={3} size="minor" class="part">Resonance</Heading>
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
    <Heading level={3} size="minor" class="part"
      >Weight and breathiness</Heading
    >
    <div data-testid="vq-how"><VoiceQualityHowBody /></div>
    <Heading level={3} size="minor" class="part">Recording</Heading>
    <p>{describeQuality(passage)}</p>
    <p>The recording checks are still being tested and may change.</p>
    <p class="sm">
      Voice clips: LibriSpeech (Panayotov et al., 2015) and VCTK (Yamagishi et
      al., University of Edinburgh), both
      <TextLink
        kind="inline"
        href="https://creativecommons.org/licenses/by/4.0/"
        >CC BY 4.0</TextLink
      >. Clips are loudness-normalised and re-encoded.
    </p>
    <TextLink kind="onward" href="#/accuracy">How accurate is it?</TextLink>
  </Collapsible>
</div>

<style>
  [data-testid="how-measured"] :global(.part) {
    margin: var(--sp-3) 0 var(--sp-1);
  }
</style>
