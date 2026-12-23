// Live resonance from live vowel labels: the vowel labeller (crates/align/src/livevowel.rs with its phone search vowelseg.rs, model
// livevowel3.bin, 0.3 s of look-ahead) finds the vowels, and the dsp measures them. LiveVowels gives one value per vowel
// (docs/research/live-vowels-3-results.md); LiveResonance the older average of the last 10 s (live-vowels-results.md, checked with the labeller
// before this one only). Worker-side only; no screen uses either yet.

import type { Dsp, ResoReading, VowelMeasure } from './dsp';

/** The ten vowels of the resonance models, in the order of the labeller's group posteriors and the dsp's label indices. */
export const VOWELS = [
  'AA',
  'AE',
  'AH',
  'AO',
  'EH',
  'ER',
  'IH',
  'IY',
  'UH',
  'UW',
] as const;
/** A frame is a vowel when that vowel's posterior is at least THETA (frozen on explore). */
export const THETA = 0.5;
/** Group posteriors per frame: the ten vowels, then everything else. */
export const GROUPS = 11;
/** Readings need 16 kHz audio. */
export const RATE = 16000;

/** The live vowel calls of the aligner engine (`@align/align.js` loaded with livevowel.bin). */
export interface VowelLabeller {
  liveVowelStart(): number;
  liveVowelPush(audio16k: Float32Array): Float32Array;
  liveVowelPieces(): Int32Array;
  liveVowelStop(): void;
}

/** Frame labels from group posteriors (frames x 11): the vowel index 0-9 when that vowel has the largest posterior of the eleven groups and
 *  it is at least theta (as the research's arg-max rule; at theta >= 0.5 the same frames), or -1. */
export function labelsOf(groups: Float32Array, theta = THETA): Int32Array {
  const n = groups.length / GROUPS;
  const out = new Int32Array(n).fill(-1);
  for (let j = 0; j < n; j++) {
    let best = 0;
    for (let g = 1; g < GROUPS; g++)
      if (groups[j * GROUPS + g] > groups[j * GROUPS + best]) best = g;
    if (best < VOWELS.length && groups[j * GROUPS + best] >= theta)
      out[j] = best;
  }
  return out;
}

/** One live resonance session: push 16 kHz blocks with the pitch frames (F0 Hz per 10 ms, 0 = unvoiced) finished since the last push. */
export class LiveResonance {
  constructor(
    private readonly labeller: VowelLabeller,
    private readonly dsp: Dsp,
  ) {
    labeller.liveVowelStart();
    dsp.resoOpen();
  }

  push(audio16k: Float32Array, f0: Float32Array): ResoReading | null {
    const labels = labelsOf(this.labeller.liveVowelPush(audio16k));
    return this.dsp.resoPush(audio16k, f0, labels);
  }

  close(): void {
    this.labeller.liveVowelStop();
    this.dsp.resoClose();
  }
}

/** The resonance of one vowel as it was said, or of 0.15 s of a held one. */
export interface LiveVowel extends VowelMeasure {
  vowel: (typeof VOWELS)[number];
  /** Seconds from the start of the stream. */
  start: number;
  end: number;
  /** 0 for the first or only piece of a vowel, then counting up while it is held. */
  piece: number;
  /** Where the held vowel it belongs to began, s (vowels that touch count as one hold, from 0.3 s); null in running speech. */
  hold: number | null;
}

/** How far the two halves of a value may lie apart in a held vowel: 15 %. */
const HALVES = Math.log(1.15);

/** Whether a value gets a dot (registered in docs/research/prereg-live-vowels-3.md, scored in live-vowels-3-results.md; the study's `shown`
 *  in bench/livevowel/w3_eval.py). Running speech: always. A held vowel: only when both halves have a value and lie within 15 %, and it is not
 *  labelled "aw", which is what a held "oo" is mostly taken for. */
export function isShown(
  v: Pick<LiveVowel, 'hold' | 'vowel' | 'formants' | 'harmonics'>,
): boolean {
  if (v.hold === null) return true;
  return (
    v.vowel !== 'AO' &&
    v.formants !== null &&
    Math.abs(v.formants - v.harmonics) <= HALVES
  );
}

/** Left edge of label frame j, s. */
const frameStart = (j: number) => 0.0075 + 0.01 * j;

/** One value per vowel, no averaging (docs/research/prereg-live-vowels-3.md): push 16 kHz blocks with the pitch frames (F0 Hz per 10 ms,
 *  0 = unvoiced) finished since the last push; returns the vowels finished by it. A vowel longer than 0.3 s comes in pieces of 0.15 s from its
 *  start while it lasts. Vowels too quiet, unvoiced or short to measure are left out. */
export class LiveVowels {
  constructor(
    private readonly labeller: VowelLabeller,
    private readonly dsp: Dsp,
  ) {
    labeller.liveVowelStart();
    dsp.vowelOpen();
  }

  push(audio16k: Float32Array, f0: Float32Array): LiveVowel[] {
    this.labeller.liveVowelPush(audio16k);
    const pieces = this.labeller.liveVowelPieces();
    const values = this.dsp.vowelPush(audio16k, f0, pieces) ?? [];
    return values.flatMap((v, i) => {
      const [vowel, a, b, piece, hold] = pieces.subarray(5 * i, 5 * i + 5);
      return v
        ? [
            {
              ...v,
              vowel: VOWELS[vowel],
              start: frameStart(a),
              end: frameStart(b),
              piece,
              hold: hold < 0 ? null : frameStart(hold),
            },
          ]
        : [];
    });
  }

  close(): void {
    this.labeller.liveVowelStop();
    this.dsp.vowelClose();
  }
}
