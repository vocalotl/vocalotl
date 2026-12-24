// The voice collections, studies and programs behind the accuracy pages. Each entry was checked on 23 December 2026
// against the DOI record, the publisher or the project's own page. `use` says what we used it for; it is never the
// source of our own result. `<i>` marks the italics of the citation.
import { figures } from './accuracy';

export interface Reference {
  id: string;
  name: string;
  use: string;
  cite: string;
  url: string;
}

const HZ = figures.heard.listening_study_hz;

export const GROUPS: { title: string; icon: string; refs: Reference[] }[] = [
  {
    title: 'Voice collections',
    icon: 'users',
    refs: [
      {
        id: 'librispeech',
        name: 'LibriSpeech',
        use: 'Test voices for Heard as, pitch, weight, breathiness and the live pitch line.',
        cite: 'Panayotov, V., Chen, G., Povey, D., & Khudanpur, S. (2015). Librispeech: An ASR corpus based on public domain audio books. <i>IEEE ICASSP 2015</i>, 5206–5210.',
        url: 'https://doi.org/10.1109/ICASSP.2015.7178964',
      },
      {
        id: 'commonvoice',
        name: 'Common Voice',
        use: 'Test voices for Heard as and live breathiness. People with several recordings, for pitch, resonance, weight and breathiness.',
        cite: 'Ardila, R., Branson, M., Davis, K., Kohler, M., Meyer, J., Henretty, M., Morais, R., Saunders, L., Tyers, F., & Weber, G. (2020). Common Voice: A massively-multilingual speech corpus. <i>LREC 2020</i>, 4218–4222.',
        url: 'https://aclanthology.org/2020.lrec-1.520/',
      },
      {
        id: 'saa',
        name: 'Speech Accent Archive',
        use: 'Test voices for Heard as, by pitch.',
        cite: 'Weinberger, S. (2015). <i>Speech Accent Archive</i>. George Mason University.',
        url: 'https://accent.gmu.edu/',
      },
      {
        id: 'ears',
        name: 'EARS',
        use: 'Test voices for Heard as, recorded in a room without echo.',
        cite: 'Richter, J., Wu, Y.-C., Krenn, S., Welker, S., Lay, B., Watanabe, S., Richard, A., & Gerkmann, T. (2024). EARS: An anechoic fullband speech dataset benchmarked for speech enhancement and dereverberation. <i>Interspeech 2024</i>, 4873–4877.',
        url: 'https://doi.org/10.21437/Interspeech.2024-153',
      },
      {
        id: 'vctk',
        name: 'VCTK',
        use: 'Test voices for pitch, and for the one short reading in Heard as.',
        cite: 'Yamagishi, J., Veaux, C., & MacDonald, K. (2019). <i>CSTR VCTK Corpus: English multi-speaker corpus for CSTR voice cloning toolkit</i> (version 0.92). University of Edinburgh.',
        url: 'https://doi.org/10.7488/ds/2645',
      },
      {
        id: 'librittsp',
        name: 'LibriTTS-P',
        use: 'Listeners’ ratings of how feminine LibriSpeech voices sound.',
        cite: 'Kawamura, M., Yamamoto, R., Shirahata, Y., Hasumi, T., & Tachibana, K. (2024). LibriTTS-P: A corpus with speaking style and speaker identity prompts for text-to-speech and style captioning. <i>Interspeech 2024</i>, 1850–1854.',
        url: 'https://doi.org/10.21437/Interspeech.2024-692',
      },
    ],
  },
  {
    title: 'Listening studies',
    icon: 'ear',
    refs: [
      {
        id: 'gelfer',
        name: 'Gelfer and Bennett 2013',
        use: `Used ${HZ[0]}, ${HZ[1]} and ${HZ[2]} Hz as pitches in an ambiguous range.`,
        cite: 'Gelfer, M. P., & Bennett, Q. E. (2013). Speaking fundamental frequency and vowel formant frequencies: Effects on perception of gender. <i>Journal of Voice, 27</i>(5), 556–566.',
        url: 'https://doi.org/10.1016/j.jvoice.2012.11.008',
      },
      {
        id: 'hillenbrand',
        name: 'Hillenbrand and Clark 2009',
        use: 'Changing pitch or resonance alone usually did not change the sex that listeners heard. Changing both usually did.',
        cite: 'Hillenbrand, J. M., & Clark, M. J. (2009). The role of f0 and formant frequencies in distinguishing the voices of men and women. <i>Attention, Perception, & Psychophysics, 71</i>(5), 1150–1166.',
        url: 'https://doi.org/10.3758/APP.71.5.1150',
      },
    ],
  },
  {
    title: 'Programs and methods',
    icon: 'ruler',
    refs: [
      {
        id: 'praat',
        name: 'Praat',
        use: 'The program we compared our pitch with.',
        cite: 'Boersma, P., Weenink, D., & Shchupak, A. (2026). <i>Praat: Doing phonetics by computer</i> [Computer program].',
        url: 'https://praat.org',
      },
      {
        id: 'pyin',
        name: 'pYIN',
        use: 'How we measure pitch from a whole recording.',
        cite: 'Mauch, M., & Dixon, S. (2014). PYIN: A fundamental frequency estimator using probabilistic threshold distributions. <i>IEEE ICASSP 2014</i>, 659–663.',
        url: 'https://doi.org/10.1109/ICASSP.2014.6853678',
      },
      {
        id: 'vtl',
        name: 'VocalTractLab',
        use: 'Made the computer voices for the resonance test.',
        cite: 'Birkholz, P. (2013). Modeling consonant-vowel coarticulation for articulatory speech synthesis. <i>PLoS ONE, 8</i>(4), e60603.',
        url: 'https://doi.org/10.1371/journal.pone.0060603',
      },
      {
        id: 'iseli',
        name: 'Iseli and Alwan 2004',
        use: 'Part of how we measure weight.',
        cite: 'Iseli, M., & Alwan, A. (2004). An improved correction formula for the estimation of harmonic magnitudes and its application to open quotient estimation. <i>IEEE ICASSP 2004, 1</i>, 669–672.',
        url: 'https://doi.org/10.1109/ICASSP.2004.1326074',
      },
      {
        id: 'houde',
        name: 'Hillenbrand and Houde 1996',
        use: 'The kind of measure we use for breathiness, checked against listeners’ ratings.',
        cite: 'Hillenbrand, J., & Houde, R. A. (1996). Acoustic correlates of breathy vocal quality: Dysphonic voices and continuous speech. <i>Journal of Speech, Language, and Hearing Research, 39</i>(2), 311–321.',
        url: 'https://doi.org/10.1044/jshr.3902.311',
      },
    ],
  },
  {
    title: 'Background noise',
    icon: 'volume-2',
    refs: [
      {
        id: 'demand',
        name: 'DEMAND',
        use: 'Noise for the live pitch line.',
        cite: 'Thiemann, J., Ito, N., & Vincent, E. (2013). The Diverse Environments Multi-channel Acoustic Noise Database (DEMAND). <i>Proceedings of Meetings on Acoustics</i>, 035081.',
        url: 'https://doi.org/10.1121/1.4799597',
      },
      {
        id: 'arte',
        name: 'ARTE',
        use: 'Rooms for live breathiness.',
        cite: 'Weisser, A., Buchholz, J. M., Oreinos, C., Badajoz-Davila, J., Galloway, J., Beechey, T., & Keidser, G. (2019). The Ambisonic Recordings of Typical Environments (ARTE) database. <i>Acta Acustica united with Acustica, 105</i>(4), 695–713.',
        url: 'https://doi.org/10.3813/AAA.919349',
      },
    ],
  },
];

export const refName = (id: string): string =>
  GROUPS.flatMap((g) => g.refs).find((r) => r.id === id)!.name;
