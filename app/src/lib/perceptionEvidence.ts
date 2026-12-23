// Evidence for the perception estimate, as shown on the in-app evidence page. Every number comes from the scored reports in
// bench/m3/results/locked/ (test1_locked_fold.txt, test2_ears.txt, test3_saa.txt, test4_perception.txt); perception.test.ts
// checks them against those files. No group of under 10 speakers is shown or can be worked out: small score bands are added
// together, counts are rounded down to tens where a small rest could be read, and the re-runs are given in words.
// The model score runs from 0 (masculine-sounding reference voices) to 1 (feminine-sounding):
// it is shown here for reference voices only, never for a person's own recording.

export const BAND_RANGE = ['below 0.10', '0.10 to 0.90', '0.90 and above'];

/** test1: per band n (down to tens) and the share labelled female; the three middle bands of the report are one. */
export const TEST1_BANDS = [
  { n: '830', f: 'under 5 %' },
  { n: '50', f: '28 %' },
  { n: '360', f: '97 %' },
] as const;

export const TEST1_GROUPS = [
  ['All held-out voices', '1,250', '0.993', '0.026', '1.2 %'],
  ['Common Voice', '940', '0.992', '0.033', ''],
  ['LibriSpeech', '300', '0.993', '0.012', ''],
] as const;

export const EARS_SUMMARY = [
  ['AUC', '0.998'],
  ['Calibration error', '0.057'],
  ['… classes weighted equally', '0.047'],
  ['Limit set in advance', '0.10'],
] as const;

export const SAA_GROUPS = [
  ['English first language', '650', '0.994', '0.013'],
  ['Other first languages', '2,310', '0.996', '0.012'],
  ['All speakers', '2,970', '0.995', '0.007'],
] as const;
export const SAA_PITCH = [
  ['Below 145 Hz', '1,270', '10', '0.872', '0.012'],
  ['145 to 165 Hz', '200', '50', '0.931', '0.083'],
  ['165 Hz and above', '1,490', '1,440', '0.966', '0.008'],
] as const;

export const LISTENERS = [
  ['All rated voices', '299', '0.83', '0.80 to 0.86'],
  ['Labelled female', '139', '0.11', '−0.08 to 0.29'],
  ['Labelled male', '160', '0.41', '0.25 to 0.53'],
] as const;

export const RERUNS = [
  ['Pitch and resonance shifted together', 'most changed side'],
  ['Median pitch 116 to 207 Hz', 'most rise'],
  ['Blend toward the other voice: pitch / resonance / both', 'most rise'],
] as const;
