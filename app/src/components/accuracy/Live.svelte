<script lang="ts">
  import Card from '../../design/Card.svelte';
  import Ban from '@lucide/svelte/icons/ban';
  import AboutTests from './AboutTests.svelte';
  import BarList from './BarList.svelte';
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
  <h2 id="a">Live pitch close to our full measurement</h2>
  <p class="top2">
    <span class="val">{live.pitch_close_pct} %</span>
  </p>
  <p class="tx">
    The share of points on the live line, in quiet, within
    {live.close_within} of the pitch we measure from the whole recording
    afterwards.
  </p>
  <h3 class="bh">How much speech gets a line</h3>
  <BarList
    max={100}
    rows={[
      bar('Quiet', live.line_quiet_pct),
      bar('Loud noise', live.line_loud_pct, true),
    ]}
  />
</Card>

<Card as="section" aria-labelledby="b">
  <h2 id="b">Live breathiness steady in noise</h2>
  <p class="top2">
    <span class="val">{live.breath_steady_pct} %</span>
  </p>
  <p class="tx">
    The share of readings in steady noise that stayed within
    {live.breath_off_db} dB of the same voice without noise.
  </p>
  <h3 class="bh">The same share in other noise</h3>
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

<p class="tx flag">
  <Ban size={18} aria-hidden="true" /><span
    >Live resonance is not shown. It did not pass our noise test.</span
  >
</p>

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
