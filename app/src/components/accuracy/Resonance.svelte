<script lang="ts">
  import Card from '../../design/Card.svelte';
  import AboutTests from './AboutTests.svelte';
  import BarList from './BarList.svelte';
  import ChanceRuler from './ChanceRuler.svelte';
  import { figures } from '../../lib/accuracy';
  import { MEASURES } from '../../lib/measures';

  const { resonance, changes, dates } = figures;
  const limit = MEASURES.ln_s.noise.value;
  const bar = (label: string, pct: string) => ({
    label,
    text: `${pct} %`,
    value: Number(pct),
  });
</script>

<Card as="section" aria-labelledby="a">
  <h2 id="a">Typical error on computer-made voices</h2>
  <p class="top2">
    <span class="val">{resonance.clear_error_pct} %</span>
  </p>
  <p class="tx">
    We know the right answer for a computer-made voice. For a real voice nobody
    does, so our error there is not known.
  </p>
  <BarList
    max={10}
    rows={[
      bar('Clear sound', resonance.clear_error_pct),
      {
        ...bar('Sound over a phone line', resonance.phone_error_pct),
        weak: true,
      },
    ]}
  />
</Card>

<Card as="section" aria-labelledby="b">
  <h2 id="b">Smallest resonance change we report</h2>
  <p class="top2">
    <span class="val">{limit.toFixed(1)} %</span>
  </p>
  <p class="tx">
    Your resonance differs between recordings, even when nothing has changed. We
    report a change only when it is larger than this.
  </p>
  <ChanceRuler lo={-limit} hi={limit} max={10} unit="%" />
  <p class="cap">Shaded: too small to report.</p>
</Card>

<AboutTests
  rows={[
    [
      'Date',
      `Computer-made voices: ${dates.computer_voices}. Repeat recordings: ${dates.repeat_recordings}.`,
    ],
    [
      'Voices',
      `${resonance.computer_voices} computer-made voices. Repeat recordings: about ${changes.people} people with more than one recording.`,
    ],
    ['Not known', 'Our error on real voices.'],
  ]}
  refs={['vtl', 'commonvoice']}
/>
