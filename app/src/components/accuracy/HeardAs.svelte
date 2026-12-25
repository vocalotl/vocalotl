<script lang="ts">
  import Metric from '../../design/Metric.svelte';
  import IconText from '../../design/IconText.svelte';
  import TextLink from '../../design/TextLink.svelte';
  import Heading from '../../design/Heading.svelte';
  import Card from '../../design/Card.svelte';
  import Users from '@lucide/svelte/icons/users';
  import AboutTests from './AboutTests.svelte';
  import BarList from '../../design/BarList.svelte';
  import DotCount from '../../design/DotCount.svelte';
  import { count, figures } from '../../lib/accuracy';

  const { heard, dates } = figures;
  const [low, weak, high] = heard.pitch_bands;
  const { listeners } = heard;
  const nearMiddle = Number(heard.one_reading_near_middle_in_10);
  const gap = (label: string, g: string) => ({
    label,
    text: g,
    value: Number(g),
  });
  const agreement = (label: string, word: string, rho: string) => ({
    label,
    text: `${word}, ${rho}`,
    value: Number(rho),
  });
</script>

<Card as="section" aria-labelledby="a">
  <div class="hero">
    <div>
      <Heading id="a">Matches the dataset label</Heading>
      <div class="top2">
        <Metric value="{heard.match_pct} %" />
      </div>
      <p class="tx"><b>This is not a figure about you.</b></p>
      <p class="tx">
        Each test voice came with a label, male or female. This is the share of
        voices where our estimate fell on the same side. The label does not say
        how listeners hear the voice.
      </p>
      <IconText as="p" class="tx" icon={Users} size="md" strong
        >Not established for trans and non‑binary voices.</IconText
      >
    </div>
    <DotCount n={100} on={Number(heard.match_pct)} />
  </div>
</Card>

<Card as="section" aria-labelledby="b">
  <Heading id="b"
    >Weakest at a pitch of {weak.from_hz} to {weak.to_hz} Hz</Heading
  >
  <p class="tx">
    The average gap between our estimates and the labels, in percentage points.
    Lower is better.
  </p>
  <BarList
    max={10}
    rows={[
      gap(`Below ${low.to_hz} Hz`, low.gap_points),
      {
        ...gap(`${weak.from_hz} to ${weak.to_hz} Hz`, weak.gap_points),
        weak: true,
      },
      gap(`${high.from_hz} Hz and above`, high.gap_points),
    ]}
  />
  <p class="tx">
    A listening study also treats this range as ambiguous. Listeners use
    resonance as well as pitch.
  </p>
</Card>

<Card as="section" aria-labelledby="c">
  <Heading id="c">Agreement with listeners</Heading>
  <p class="tx">
    Other people rated how feminine {count(listeners.voices)} of these voices
    sound. At 1, our estimate follows their ratings fully. At 0, it does not
    follow them at all.
  </p>
  <BarList
    max={1}
    rows={[
      agreement('All voices', 'Good', listeners.all),
      agreement('Labelled male', 'Moderate', listeners.male),
      {
        ...agreement('Labelled female', 'Nearly none', listeners.female),
        weak: true,
      },
    ]}
  />
</Card>

<Card as="section" aria-labelledby="d">
  <Heading id="d">One short reading is less certain</Heading>
  <p class="tx">
    In the main test, we combined all recordings of each voice. With one short
    reading, about {nearMiddle} in 10 voices could come out near “Ambiguous”.
  </p>
  <DotCount n={10} on={10 - nearMiddle} />
</Card>

<AboutTests
  rows={[
    [
      'Date',
      `Main test: ${dates.main_test}. One short reading: a simulation, ${dates.one_reading}.`,
    ],
    [
      'Voices',
      `${count(heard.test_voices)} people whose voices were new to our model. The pitch test used about ${count(heard.pitch_voices)} other people. The one short reading used ${count(heard.one_reading_voices)} other voices.`,
    ],
    [
      'Second check',
      `In a collection recorded without echo, more than ${heard.ears_match_over_in_10} in 10 voices matched their label.`,
    ],
    [
      'Not known',
      'If each label is how that person describes themselves.',
    ],
  ]}
  refs={[
    'commonvoice',
    'librispeech',
    'saa',
    'ears',
    'librittsp',
    'vctk',
    'gelfer',
    'hillenbrand',
  ]}
/>

<div>
  <TextLink kind="onward" href="#/perception">How the estimate works</TextLink>
</div>
