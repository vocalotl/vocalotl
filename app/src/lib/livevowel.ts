// Live resonance from live vowel labels (docs/research/live-vowels-results.md): the vowel labeller (crates/align/src/livevowel.rs,
// model livevowel.bin, 92.5 ms look-ahead) labels each 10 ms frame, and the dsp's live resonance (crates/dsp/src/livereso.rs) reads
// the vowel chunks of the last 10 s on the check-in scale. Worker-side only; no screen uses it yet.

import type { Dsp, ResoReading } from './dsp';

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
