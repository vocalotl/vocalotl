// Live resonance from live vowel labels: the vowel labeller (crates/align/src/livevowel.rs with its phone search vowelseg.rs, model
// livevowel3.bin, 0.3 s of look-ahead) finds the vowels, and the dsp measures them, one value per vowel
// (docs/research/live-vowels-3-results.md). Worker-side only.

import type { Dsp, VowelMeasure } from './dsp';

/** The ten vowels of the resonance models, in the order of the labeller's vowel numbers and the dsp's label indices. */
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
/** Readings need 16 kHz audio. */
export const RATE = 16000;

/** The live vowel calls of the aligner engine (`@align/align.js` loaded with livevowel.bin). */
export interface VowelLabeller {
  liveVowelStart(): number;
  liveVowelPush(audio16k: Float32Array): Float32Array;
  liveVowelPieces(): Int32Array;
  liveVowelStop(): void;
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
