<script lang="ts">
  import IconText from '../../design/IconText.svelte';
  import Row from '../../design/Row.svelte';
  import Divided from '../../design/Divided.svelte';
  import Heading from '../../design/Heading.svelte';
  import Card from '../../design/Card.svelte';
  import Users from '@lucide/svelte/icons/users';
  import Ear from '@lucide/svelte/icons/ear';
  import AudioLines from '@lucide/svelte/icons/audio-lines';
  import Waves from '@lucide/svelte/icons/waves';
  import Scale from '@lucide/svelte/icons/scale';
  import Activity from '@lucide/svelte/icons/activity';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import Ban from '@lucide/svelte/icons/ban';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import { accuracyHref, figures, PAGES } from '../../lib/accuracy';
  import { MEASURES } from '../../lib/measures';

  const { heard, pitch, resonance, live } = figures;
  const weak = heard.pitch_bands[1];
  const ROWS = [
    {
      page: 'heard-as',
      icon: Ear,
      text: `${heard.match_pct} % of test voices matched their dataset label, male or female. This is not a figure about you.`,
      weak: `Weakest: a pitch of ${weak.from_hz} to ${weak.to_hz} Hz`,
    },
    {
      page: 'pitch',
      icon: AudioLines,
      text: `${pitch.praat.within_in_20} of 20 voices were within ${pitch.praat.within_st} semitone of Praat, another pitch program.`,
      weak: 'Weakest: recordings from another device',
    },
    {
      page: 'resonance',
      icon: Waves,
      text: `On computer-made voices, the typical error was ${resonance.clear_error_pct} %.`,
      weak: 'Weakest: sound over a phone line',
    },
    {
      page: 'weight-and-breathiness',
      icon: Scale,
      text: `We report a change only above ${MEASURES.weight.noise.value.toFixed(1)} dB in weight or ${MEASURES.breath.noise.value.toFixed(1)} dB in breathiness.`,
      weak: 'Not good enough to compare you with other people',
      ban: true,
    },
    {
      page: 'live',
      icon: Activity,
      text: `${live.pitch_close_pct} % of points on the live pitch line were close to our full measurement, in quiet.`,
      weak: 'Weakest: loud noise, or noise that comes and goes',
    },
  ] as const;
</script>

<Card as="section" edge aria-labelledby="u">
  <Heading id="u" class="what">What we can’t tell you yet</Heading>
  <ul class="open2">
    <IconText as="li" icon={Users} size="lg" tone="muted">
      <Heading level={3} size="item">Trans and non‑binary voices</Heading>
      <p>Accuracy for these voices is not established.</p>
    </IconText>
    <IconText as="li" icon={Ear} size="lg" tone="muted">
      <Heading level={3} size="item">How people hear you</Heading>
      <p>We have not done a listening study of our own.</p>
    </IconText>
  </ul>
</Card>

<Card as="section" pad="none" class="list" aria-labelledby="w">
  <Divided>
    <Heading id="w" class="listhead">What we tested</Heading>
    <Divided as="ul">
      {#each ROWS as r (r.page)}
        <li>
          <Row href={accuracyHref(r.page)} list icon={r.icon}>
            {#snippet words()}
              <b>{PAGES[r.page]}</b>
              <span>{r.text}</span>
              <IconText class="muted" icon={'ban' in r ? Ban : TriangleAlert}
                >{r.weak}</IconText
              >
            {/snippet}
          </Row>
        </li>
      {/each}
    </Divided>
  </Divided>
</Card>

<Card pad="none" class="list">
  <Row href={accuracyHref('references')} list icon={BookOpen}>
    {#snippet words()}
      <b>References</b>
      <span>The voice collections, studies and programs we used</span>
    {/snippet}
  </Row>
</Card>
