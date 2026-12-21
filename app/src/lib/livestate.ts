// What the Live meter says about the input right now, from the pitch engine's reading.
import type { Reading } from './livepitch';

/** Quiet for this long (s) before the trace says "No voice": a pause between words is not an absence. */
export const NO_VOICE_S = 1;

export type Gap = 'silent' | 'noise';

/** The reading may carry `noise` once the engine's noise gate reports it; until then it is never set. */
export type LiveReading = Reading & { noise?: boolean };

export function gapOf(r: LiveReading, listening: boolean, heardS: number): Gap | null {
  if (!listening) return null;
  if (r.noise) return 'noise';
  if (r.voiced) return null;
  return (Number.isFinite(r.quietS) ? r.quietS : heardS) >= NO_VOICE_S ? 'silent' : null;
}

export const GAP_TEXT: Record<Gap, string> = { silent: 'No voice', noise: 'Noise' };
