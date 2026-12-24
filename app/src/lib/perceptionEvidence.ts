// The rows of the in-app evidence page. Every figure comes from data/app/evidence.json, which data/evidence/build.py makes
// from the results files and which shows no group of under 10 speakers; only the words are here.
// The model score runs from 0 (masculine-sounding reference voices) to 1 (feminine-sounding):
// it is shown here for reference voices only, never for a person's own recording.
import evidence from '../../../data/app/evidence.json';

const heard = evidence.heard;
export const count = (n: number) => n.toLocaleString('en-US');
const [low, high] = heard.bands.cuts;

export const BAND_RANGE = [
  `below ${low}`,
  `${low} to ${high}`,
  `${high} and above`,
];

export const TEST1_BANDS = heard.bands.rows.map((b) => ({
  n: count(b.n),
  f: b.female_under_pct ? `under ${b.female_under_pct} %` : `${b.female_pct} %`,
}));

const NAMES: Record<string, string> = {
  all: 'All held-out voices',
  commonvoice: 'Common Voice',
  librispeech: 'LibriSpeech',
};
export const TEST1_GROUPS = heard.groups.map((g) => [
  NAMES[g.id],
  count(g.n),
  g.auc,
  g.ece,
  g.less_certain_pct ? `${g.less_certain_pct} %` : '',
]);

export const EARS_SUMMARY = [
  ['AUC', heard.ears.auc],
  ['Calibration error', heard.ears.ece],
  ['… classes weighted equally', heard.ears.ece_balanced],
  ['Limit set in advance', heard.ears.ece_limit],
];

const LANGUAGES: Record<string, string> = {
  english_l1: 'English first language',
  other_l1: 'Other first languages',
  all: 'All speakers',
};
export const SAA_GROUPS = heard.saa.groups.map((g) => [
  LANGUAGES[g.id],
  count(g.n),
  g.auc,
  g.ece,
]);
const PITCH: Record<string, string> = {
  below145: 'Below 145 Hz',
  '145to165': '145 to 165 Hz',
  from165: '165 Hz and above',
};
export const SAA_PITCH = heard.saa.pitch.map((g) => [
  PITCH[g.id],
  count(g.n),
  count(g.female),
  g.auc,
  g.ece,
]);

const RATED: Record<string, string> = {
  all: 'All rated voices',
  F: 'Labelled female',
  M: 'Labelled male',
};
export const LISTENERS = heard.listeners.map((g) => [
  RATED[g.id],
  count(g.n),
  g.rho,
  `${g.low} to ${g.high}`,
]);

// which way the score moved; build.py checks each against the report
export const RERUNS = [
  ['Pitch and resonance shifted together', 'most changed side'],
  ['Median pitch 116 to 207 Hz', 'most rise'],
  ['Blend toward the other voice: pitch / resonance / both', 'most rise'],
];

/** The voices behind each card. */
export const VOICES = {
  test1: TEST1_GROUPS[0][1],
  ears: count(heard.ears.n),
  saa: SAA_GROUPS[2][1],
  listeners: LISTENERS[0][1],
  reruns: count(heard.reruns.voices),
};
