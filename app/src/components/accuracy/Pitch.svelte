<script lang="ts">
  import Metric from '../../design/Metric.svelte';
  import IconText from '../../design/IconText.svelte';
  import Heading from '../../design/Heading.svelte';
  import Card from '../../design/Card.svelte';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import AboutTests from './AboutTests.svelte';
  import ChanceRuler from '../../design/ChanceRuler.svelte';
  import { count, figures } from '../../lib/accuracy';
  import { MEASURES } from '../../lib/measures';

  const { pitch, changes, dates } = figures;
  const { praat } = pitch;
  const lo = Number(praat.low_st.replace('−', '-'));
  const hi = Number(praat.high_st);
  const limit = MEASURES.f0_med.noise.value;
</script>

<Card as="section" aria-labelledby="a">
  <Heading id="a">Compared with another program</Heading>
  <p class="tx">
    {praat.within_in_20} of 20 voices were within {praat.within_st} semitone of
    Praat, another program that measures pitch. A semitone is the step from one
    piano key to the next.
  </p>
  <ChanceRuler {lo} {hi} max={6} unit="semitones" />
  <p class="cap">
    Shaded: {praat.within_in_20} of 20 voices, from
    {Math.abs(lo).toFixed(1)} below Praat to {praat.high_st} above.
  </p>
  <p class="tx">
    Praat can be wrong too, so this shows agreement, not our exact error.
  </p>
</Card>

<Card as="section" aria-labelledby="b">
  <Heading id="b">Smallest pitch change we report</Heading>
  <div class="top2">
    <Metric value={limit.toFixed(1)} unit="semitones" />
  </div>
  <p class="tx">
    Your pitch differs between recordings, even when nothing has changed. We
    report a change only when it is larger than this.
  </p>
  <ChanceRuler lo={-limit} hi={limit} max={6} unit="semitones" />
  <p class="cap">Shaded: too small to report.</p>
  <IconText as="p" class="tx" icon={TriangleAlert} size="md" strong
    >Use the same microphone. With another device, the limit would be about
    {changes.other_device_st} semitones, from a small test of about
    {changes.other_device_people} people.</IconText
  >
</Card>

<AboutTests
  rows={[
    [
      'Date',
      `Praat: ${dates.praat}. Repeat recordings: ${dates.repeat_recordings}.`,
    ],
    [
      'Voices',
      `Praat: ${count(praat.voices)} people reading aloud. Repeat recordings: about ${changes.people} people with more than one recording.`,
    ],
    [
      'Not known',
      'Our exact error, and how phones and other rooms affect it.',
    ],
  ]}
  refs={['praat', 'librispeech', 'vctk', 'commonvoice']}
/>
