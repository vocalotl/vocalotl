<script lang="ts">
  import IconText from '../../design/IconText.svelte';
  import Metric from '../../design/Metric.svelte';
  import Heading from '../../design/Heading.svelte';
  import Card from '../../design/Card.svelte';
  import Ban from '@lucide/svelte/icons/ban';
  import AboutTests from './AboutTests.svelte';
  import ChanceRuler from '../../design/ChanceRuler.svelte';
  import { figures } from '../../lib/accuracy';
  import { MEASURES } from '../../lib/measures';

  const { weight, dates } = figures;
  const CARDS = [
    {
      id: 'a',
      name: 'Smallest weight change we report',
      limit: MEASURES.weight.noise.value,
    },
    {
      id: 'b',
      name: 'Smallest breathiness change we report',
      limit: MEASURES.breath.noise.value,
    },
  ];
</script>

<div class="two">
  {#each CARDS as c (c.id)}
    <Card as="section" aria-labelledby={c.id}>
      <Heading id={c.id}>{c.name}</Heading>
      <div class="top2">
        <Metric value={c.limit.toFixed(1)} unit="dB" />
      </div>
      <ChanceRuler lo={-c.limit} hi={c.limit} max={6} unit="dB" />
      <p class="cap">Shaded: too small to report.</p>
    </Card>
  {/each}
</div>
<p class="tx">
  Both differ between recordings, even when nothing has changed. We report a
  change only when it is larger than this.
</p>

<Card as="section" aria-labelledby="c">
  <IconText icon={Ban} size="lg" tone="muted">
    <Heading id="c">Not compared with other people</Heading>
    <p class="tx">
      We tested if one person’s values stay steady enough to compare people.
      They do not. The app compares you only with your own recordings.
    </p>
  </IconText>
</Card>

<AboutTests
  rows={[
    [
      'Date',
      `Repeat recordings: ${dates.repeat_voice_quality}. Comparing people: ${dates.comparing_people}.`,
    ],
    [
      'Voices',
      `People reading different chapters of audiobooks: ${weight.weight_people} for weight, ${weight.breath_people} for breathiness. Comparing people: at least ${weight.compared_people} people.`,
    ],
    [
      'Not known',
      'If the numbers match what people hear, and how phones affect them.',
    ],
  ]}
  refs={['librispeech', 'commonvoice', 'iseli', 'houde']}
/>
