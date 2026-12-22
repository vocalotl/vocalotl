// What the Live meter says about the input right now, from the pitch engine's reading.
import { GATE_FLOOR_WAIT_S, GATE_RUN, HOP_S, type Reading } from './livepitch';

/** Quiet for this long (s) before the trace says "No voice": a pause between words is not an absence. */
export const NO_VOICE_S = 1;
/** Before any voice: the end of the first run the engine can draw of a voice already sounding when the microphone opened (its wait for
 *  the noise floor, then its shortest run), plus one update (40 ms). "No voice" any earlier would flash just before that voice shows. */
export const NO_VOICE_FIRST_S = GATE_FLOOR_WAIT_S + GATE_RUN * HOP_S + 0.04;

export type Gap = 'silent' | 'noise';

/** The reading may carry `noise` once the engine's noise gate reports it; until then it is never set. */
export type LiveReading = Reading & { noise?: boolean };

/** How long (s) the engine has listened: the audio it has answered for, so that a slow start or a busy device does not count against a
 *  voice it has not reached yet; the wall clock while no frame has come at all. */
export const heard = (frames: number, clockS: number) =>
  frames ? frames * HOP_S : clockS;

/** `heardS`: how long the engine has listened (`heard`). */
export function gapOf(
  r: LiveReading,
  listening: boolean,
  heardS: number,
): Gap | null {
  if (!listening) return null;
  if (r.noise) return 'noise';
  if (r.voiced) return null;
  const quiet = Number.isFinite(r.quietS)
    ? r.quietS >= NO_VOICE_S
    : heardS >= NO_VOICE_FIRST_S;
  return quiet ? 'silent' : null;
}

export const GAP_TEXT: Record<Gap, string> = {
  silent: 'No voice',
  noise: 'Noise',
};
