// Where one more recording of a voice would usually land, per measurement: the same rule for a map voice and for you, from
// the frozen one-take error that "Heard as" uses (data/app/constants.json `take_error`, in the shipped model's standardised
// units). "Usual" is the 5th to the 95th percentile of that error around the measured value, "middle" its middle half.
// The range is worked out in the model's units, so it need not be even in the units shown.
import core from '../../../bench/m3/m3_model.json';
import { take_error } from '../../../data/app/constants.json';
import type { M3Cue } from './m3';
import { toDisplay, toModel } from './measures';

/** How much wider than the frozen one-take error a range is drawn (a study is setting a factor per case: a good take, a
 *  narrow band, some noise, few vowels). The one input for it, used by every range and by "Heard as". */
export const WIDENING = 1;

/** Standard normal quantiles: 9 in 10 lie within the first, 1 in 2 within the second. */
const USUAL_Z = 1.6448536269514722;
const MIDDLE_Z = 0.6744897501960817;

export type Interval = [lo: number, hi: number];
export interface Spread {
  /** The measured value, in the unit shown (data/measures.json). */
  at: number;
  middle: Interval;
  usual: Interval;
}

/** One take's standard deviation of a measurement, in the model's units (semitones, ln or the value itself). */
export function oneTakeSd(id: M3Cue, widening = WIDENING): number {
  const i = core.cues.indexOf(id);
  return Math.sqrt(take_error[i][i]) * core.standardisation.scale[i] * widening;
}

/** A measurement's value and ranges, in the unit shown. `value` is in the units of your own result (`Cues`), which are the
 *  map voices' too; null when there is no value. */
export function spreadOf(
  id: M3Cue,
  value: number | null | undefined,
  widening = WIDENING,
): Spread | null {
  const x = typeof value === 'number' ? toModel(id, value) : NaN;
  if (!Number.isFinite(x)) return null;
  const sd = oneTakeSd(id, widening);
  const around = (z: number): Interval => [
    toDisplay(id, x - z * sd),
    toDisplay(id, x + z * sd),
  ];
  return {
    at: toDisplay(id, x),
    middle: around(MIDDLE_Z),
    usual: around(USUAL_Z),
  };
}
