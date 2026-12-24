// Reliable-change rule (design spec, Progress): a change between two sessions is reported only when it exceeds both
//   (a) 1.96 * sqrt(se1^2 + se2^2), the noise of the two readings themselves, and
//   (b) the measure's cross-session smallest detectable change (SDC),
// and only when the two sessions were recorded with the same microphone and setup (`setupOf`): across a device change
// the pitch SDC was 10 st against 3.15 st (docs/research/pitch-sdc-locked-results.md), so no claim is made.
// Pure and shared: Home uses it for the change since the first session, the Progress charts (step 4) for the trend sentence.

/** z for a 95% interval. */
export const Z95 = 1.96;

// The smallest change that can be told from noise (the `sdc` of `reliableChange`) is `noiseRel` of `measures.ts`, from
// data/measures.json with the study that gives it (docs/research/pitch-sdc-locked-results.md). Resonance: it replaces 5.08%
// (29 speakers with longer sessions), which falsely alerted 12.2% of the locked pairs. Pitch: it only confirms large changes
// (a sustained 2 st change alerts about 14% of pairs).

import { DEFAULT_PASSAGE, type PassageId } from './passages';

/// What identifies the recording setup of a session; two sessions with different keys are not comparable. It starts with
/// the passage that was read (a session without one is Rainbow), then the microphone key. A
/// microphone session is keyed by the input device (id, else label), the capture sample rate and the browser; a file has
/// no microphone information, so files are compared only with files of the same rate and browser (their own risk) and
/// never with microphone sessions.
export function setupOf(s: {
  passage?: PassageId;
  source: 'microphone' | 'file';
  device: {
    userAgent: string;
    label?: string;
    settings?: Record<string, unknown>;
    sampleRate: number;
  };
}): string {
  const d = s.device;
  const id =
    s.source === 'microphone'
      ? String(d.settings?.deviceId ?? d.label ?? '')
      : '';
  return `${s.passage ?? DEFAULT_PASSAGE}|${s.source}|${id}|${d.sampleRate}|${d.userAgent}`;
}

/// Why two setups (`setupOf`) cannot be compared: another microphone or setup ('mic'), else another text ('text'); null
/// when they can.
export type NotComparable = 'mic' | 'text';
export function whyNotComparable(a: string, b: string): NotComparable | null {
  if (a === b) return null;
  const mic = (k: string) => k.slice(k.indexOf('|') + 1);
  return mic(a) !== mic(b) ? 'mic' : 'text';
}

export interface Reading {
  /** The estimate (a ratio-type quantity: scale, or F0 in Hz). */
  value: number;
  /** Its 95% range [lo, hi], or null when none was computed. */
  ci: [number, number] | null;
  /** The recording setup (`setupOf`); when both readings have one and they differ, the change is not comparable. */
  setup?: string;
}

export interface Change {
  /** Natural-log ratio later/earlier. */
  logRatio: number;
  /** Relative change, later/earlier - 1. */
  rel: number;
  /** The threshold on the log scale: max(1.96 sqrt(se1^2 + se2^2), SDC). */
  threshold: number;
  reliable: boolean;
  /** False when the two readings come from different microphones, setups or texts: no claim, whatever the size. */
  comparable: boolean;
  /** Why not, when not comparable: 'mic' (another microphone or setup) or 'text' (another passage). */
  why: NotComparable | null;
}

/// Standard error on the log scale from a 95% range: the range spans 2 * 1.96 se.
export function logSe(r: Reading): number {
  if (!r.ci) return NaN;
  const [lo, hi] = r.ci;
  if (!(lo > 0) || !(hi >= lo)) return NaN;
  return (Math.log(hi) - Math.log(lo)) / (2 * Z95);
}

/// The rule as one function. Work is on the log scale because the scale and F0 are ratio quantities; `sdcRel` is the
/// relative SDC (0.0565 = 5.65%). A reading without a range, an SDC that is null, or two different setups never give a reliable change.
export function reliableChange(
  earlier: Reading,
  later: Reading,
  sdcRel: number | null,
): Change | null {
  if (!(earlier.value > 0) || !(later.value > 0)) return null;
  const logRatio = Math.log(later.value / earlier.value);
  const why =
    earlier.setup === undefined || later.setup === undefined
      ? null
      : whyNotComparable(earlier.setup, later.setup);
  const comparable = why === null;
  const noise = Z95 * Math.hypot(logSe(earlier), logSe(later));
  const sdc = sdcRel === null ? NaN : Math.log1p(sdcRel);
  const threshold = Math.max(noise, sdc);
  return {
    logRatio,
    rel: Math.expm1(logRatio),
    threshold,
    // NaN thresholds (missing range or SDC) make the comparison false: no claim.
    reliable: comparable && Math.abs(logRatio) > threshold,
    comparable,
    why,
  };
}

/// Direction word for a reliable change.
export function direction(c: Change): 'up' | 'down' | 'none' {
  if (!c.reliable) return 'none';
  return c.logRatio > 0 ? 'up' : 'down';
}
