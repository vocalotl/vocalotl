<script lang="ts">
  import IconText from '../../design/IconText.svelte';
  import Metric from '../../design/Metric.svelte';
  import Heading from '../../design/Heading.svelte';
  import Card from '../../design/Card.svelte';
  import Ban from '@lucide/svelte/icons/ban';
  import AboutTests from './AboutTests.svelte';
  import BarList from '../../design/BarList.svelte';
  import { figures } from '../../lib/accuracy';

  const { live, dates } = figures;
  const bar = (label: string, pct: string, weak = false) => ({
    label,
    text: `${pct} %`,
    value: Number(pct),
    weak,
  });
</script>

<Card as="section" aria-labelledby="a">
  <Heading id="a">Live pitch close to our full measurement</Heading>
  <div class="top2">
    <Metric value="{live.pitch_close_pct} %" />
  </div>
  <p class="tx">
    The share of points on the live line, in quiet, within
    {live.close_within} of the pitch we measure from the whole recording
    afterwards.
  </p>
  <Heading level={3} size="item" class="bh"
    >How much speech gets a line</Heading
  >
  <BarList
    max={100}
    rows={[
      bar('Quiet', live.line_quiet_pct),
      bar('Loud noise', live.line_loud_pct, true),
    ]}
  />
</Card>

<Card as="section" aria-labelledby="b">
  <Heading id="b">Live breathiness steady in noise</Heading>
  <div class="top2">
    <Metric value="{live.breath_steady_pct} %" />
  </div>
  <p class="tx">
    The share of readings in steady noise that stayed within
    {live.breath_off_db} dB of the same voice without noise.
  </p>
  <Heading level={3} size="item" class="bh"
    >The same share in other noise</Heading
  >
  <BarList
    max={100}
    rows={[
      bar('Steady noise', live.breath_steady_pct),
      bar('One other person talking', live.breath_talker_pct),
      bar(
        'Noise that comes and goes',
        live.breath_coming_going_pct,
        true,
      ),
    ]}
  />
</Card>

<IconText as="p" class="tx" icon={Ban} size="md" strong
  >Live resonance is not shown. It did not pass our noise test.</IconText
>

<AboutTests
  rows={[
    [
      'Date',
      `Pitch: ${dates.live_pitch}. Breathiness: ${dates.live_breathiness}.`,
    ],
    [
      'Voices',
      `${live.pitch_people} people for pitch, ${live.breath_people} for breathiness. We added the noise by computer.`,
    ],
    [
      'Not known',
      'How well it works on phones, or when you raise your voice over noise.',
    ],
  ]}
  refs={['librispeech', 'commonvoice', 'demand', 'arte', 'pyin']}
/>
