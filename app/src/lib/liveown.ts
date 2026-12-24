// Measures read against your own usual (breathiness; weight when its check passes): which state the row is in, and where
// the reading sits against your usual. Breathiness: the live estimator of crates/dsp/src/livebreath.rs, docs/research/live-vq-gate-results.md.
import type { BreathReading } from './dsp';
import { MEASURES } from './measures';
import { BASELINE_N, voiceQualityMeasure } from './voicequality';
import type { Session } from './storage';

export type OwnState = 'reading' | 'noisy' | 'none' | 'needbase';
export type Verdict = 'higher' | 'lower' | 'usual';

/** Your usual breathiness: the baseline of your saved recordings (newest first), null until there are BASELINE_N on one setup. */
export function usualBreath(newestFirst: Session[]): number | null {
  return (
    voiceQualityMeasure([...newestFirst].reverse(), 'breath').baseline?.mean ??
    null
  );
}

/**
 * The state of the breathiness row. It fails closed: without a pause of 0.6 s in the last 60 s of audio,
 * or without speech, the noise cannot be judged, so nothing is read.
 */
export function breathState(
  r: BreathReading | null,
  usual: number | null,
): OwnState {
  if (usual === null) return 'needbase';
  if (!r || r.too_noisy === null) return 'none';
  if (r.too_noisy) return 'noisy';
  return r.value === null ? 'none' : 'reading';
}

export const verdict = (
  value: number,
  usual: number,
  band = MEASURES.breath.noise.value,
): Verdict =>
  value > usual + band ? 'higher' : value < usual - band ? 'lower' : 'usual';

/** Position (0 to 1) of a reading on the lane: your usual band is the middle 0.30, the lane spans about 3.3 bands. */
export const lanePos = (
  value: number,
  usual: number,
  band = MEASURES.breath.noise.value,
): number =>
  Math.max(0.02, Math.min(0.98, 0.5 + ((value - usual) / band) * 0.15));

export { BASELINE_N };
