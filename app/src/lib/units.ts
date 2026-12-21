/** Semitones from `ref` to `hz` (12 log2 of the ratio). */
export const semitones = (hz: number, ref: number) => 12 * Math.log2(hz / ref);

/** Hz of a pitch in semitones re 100 Hz, the dsp's `*_st_re100` unit. */
export const stToHz = (st: number) => 100 * 2 ** (st / 12);
