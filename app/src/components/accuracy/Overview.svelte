<script lang="ts">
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
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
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

<Card as="section" class="unk" aria-labelledby="u">
  <h2 id="u">What we can’t tell you yet</h2>
  <ul class="open2">
    <li>
      <Users size={22} aria-hidden="true" />
      <div>
        <h3>Trans and non‑binary voices</h3>
        <p>Accuracy for these voices is not established.</p>
      </div>
    </li>
    <li>
      <Ear size={22} aria-hidden="true" />
      <div>
        <h3>How people hear you</h3>
        <p>We have not done a listening study of our own.</p>
      </div>
    </li>
  </ul>
</Card>

<Card as="section" class="list" aria-labelledby="w">
  <h2 id="w">What we tested</h2>
  <ul>
    {#each ROWS as r (r.page)}
      {@const Icon = r.icon}
      <li>
        <a class="mrow" href={accuracyHref(r.page)}>
          <span class="ic"><Icon size={20} aria-hidden="true" /></span>
          <span class="t">
            <b>{PAGES[r.page]}</b>
            <span>{r.text}</span>
            <span class="wk">
              {#if 'ban' in r}
                <Ban size={16} aria-hidden="true" />
              {:else}
                <TriangleAlert size={16} aria-hidden="true" />
              {/if}
              <span>{r.weak}</span>
            </span>
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </a>
      </li>
    {/each}
  </ul>
</Card>

<Card href={accuracyHref('references')} class="mrow">
  <span class="ic"><BookOpen size={20} aria-hidden="true" /></span>
  <span class="t">
    <b>References</b>
    <span>The voice collections, studies and programs we used</span>
  </span>
  <ChevronRight size={20} aria-hidden="true" />
</Card>
