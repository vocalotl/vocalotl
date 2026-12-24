// The measurements the app shows (docs/architecture.md). Numbers come from data/measures.json: field, units, decimals, least
// evidence and noise limit. Names, icons and help texts are here. Every screen looks them up; none types its own.
import data from '../../../data/measures.json';
import { semitones, stToHz } from './units';
import type { M3Cue } from './m3';

/** The model's seven measurements and the two voice-quality ones. */
export type Measured = M3Cue | 'weight' | 'breath';

export interface Definition {
  /** The field of the batch tables (data/cues/*.v3). */
  table?: string;
  /** The field of your own result (`Cues`). */
  app?: string;
  /** The model's units: semitones re 100 Hz, natural log, or the value itself. */
  model?: 'st' | 'ln' | 'value';
  /** Shown value = factor x the value (model 'ln' and 'value'). */
  show?: number;
  unit: string;
  decimals: number;
  /** Shown with its sign. */
  signed?: boolean;
  /** Fields of data/validation/exclusions.json that empty it on a map voice. */
  blank?: { cue_blanks: string[] };
  least?: {
    voiced_s?: number;
    vowel_categories?: number;
    vowel_frames?: number;
    cpps_frames?: number;
  };
  noise: {
    value: number;
    unit: string;
    /** Did not repeat closely enough to carry a progress claim. */
    experimental: boolean;
    tested_with?: { vowel_categories?: number; s_tokens?: number };
  };
}

export const MEASURES = data.measures as unknown as Record<
  Measured,
  Definition
>;
/** Length of a pitch frame (s). */
export const F0_FRAME_S = data.f0_frame_s;
/** What a whole reading needs (data/measures.json "passage"). */
export const PASSAGE = data.passage;
/** The model's measurements, in its order. */
export const CUE_IDS = (Object.keys(MEASURES) as Measured[]).filter(
  (id): id is M3Cue => MEASURES[id].model !== undefined,
);

/** Voiced speech a pitch number needs (s): the minimum of the voice check and of the corpus tables. */
export const MIN_VOICED_S = MEASURES.f0_med.least!.voiced_s!;
/** Different vowels the vowel spread needs. */
const MIN_VOWELS = MEASURES.vdisp.least!.vowel_categories!;

export type IconKey =
  | 'audio-lines'
  | 'trending-up'
  | 'activity'
  | 'waves'
  | 'scan-search'
  | 'audio-waveform'
  | 'move-horizontal';

/** The units of data/measures.json as written beside a number (`short`) and as said or spelled out (`long`; a difference
 *  of percent is in points). */
export const UNITS: Record<string, { short: string; long: string }> = {
  Hz: { short: 'Hz', long: 'hertz' },
  kHz: { short: 'kHz', long: 'kilohertz' },
  st: { short: 'st', long: 'semitones' },
  '%': { short: '%', long: 'points' },
};

export interface CueText<I extends IconKey = IconKey> {
  name: string;
  icon: I;
  /** Plain explanation (behind a tap on the cues page). */
  what: string;
  /** Why the value may be missing. */
  missing: string;
  /** What it is, in one line, under a voice's value in the map's panel. */
  means: string;
  /** Added there when a map voice has no value because of its recordings. */
  cut?: string;
}

/** Said for a measurement of yours that the recording cannot give: the "s" above a low band end. */
export const LEFT_OUT_BAND = 'Left out: this microphone cuts high sounds.';

const noPitch = `Under ${MIN_VOICED_S} s of voiced speech.`;

export const TEXT = {
  f0_med: {
    name: 'Pitch',
    icon: 'audio-lines',
    what: 'Middle pitch of your voiced speech. Same as the Pitch tile.',
    missing: noPitch,
    means: 'How high the voice is.',
  },
  f0_p90: {
    name: 'Upper pitch',
    icon: 'trending-up',
    what: 'Pitch in your highest 10 %. Same as “highest 10 % above” in the Pitch tile.',
    missing: noPitch,
    means: 'How high the voice goes in its highest moments.',
  },
  f0_sd: {
    name: 'Pitch variation',
    icon: 'activity',
    what: 'How much your pitch moves, in semitones. Livelier speech is larger.',
    missing: noPitch,
    means: 'How much the pitch moves up and down.',
  },
  ln_s: {
    name: 'Resonance',
    icon: 'waves',
    what: 'Vocal tract size from the vowels. 100 % is the reference voice; higher is a shorter tract. Same as the Resonance tile.',
    missing: 'No usable range for the resonance.',
    means:
      'How bright the voice sounds. Smaller throats and mouths sound brighter.',
  },
  f2n: {
    name: 'Vowel brightness',
    icon: 'scan-search',
    what: 'Second formant of your vowels against a reference voice (0 = reference). Brighter is positive.',
    missing: 'Too few clear vowels.',
    means: 'How bright the vowels sound. 0 is our reference voice.',
  },
  ln_speak: {
    name: '“s” brightness',
    icon: 'audio-waveform',
    what: 'Where the hiss of your “s” is loudest, in kHz. Sharper is higher.',
    missing: 'No clear “s” sounds.',
    means: 'How sharp the “s” sounds are.',
    cut: 'High sounds are cut off in this voice’s recordings.',
  },
  vdisp: {
    name: 'Vowel spread',
    icon: 'move-horizontal',
    what: 'How far apart your vowels are. A weak cue.',
    missing: `Too few different vowels were clear (at least ${MIN_VOWELS} are needed).`,
    means: 'How different the vowels are from each other.',
  },
} as const satisfies Record<M3Cue, CueText>;

/// A noise limit as written: "3.8 st", "7.6 %", "0.11", "×/÷ 1.24".
export function noiseText(id: Measured): string {
  const { value, unit } = MEASURES[id].noise;
  if (unit === '×/÷') return `${unit} ${value}`;
  return unit ? `${value} ${unit}` : String(value);
}
/// The noise limit of a pitch or resonance measurement as a relative change (3.8 st = 0.2454, 7.6 % = 0.076).
export function noiseRel(id: 'f0_med' | 'ln_s'): number {
  const { value, unit } = MEASURES[id].noise;
  return unit === 'st' ? 2 ** (value / 12) - 1 : value / 100;
}
/// The noise figure to print beside a recording's value, or null: a figure holds only for recordings like those it was tested
/// on. Without a recording (`of` absent) it describes the measurement.
export function noiseFigure(
  id: M3Cue,
  of?: { vowelCategories?: number; sTokens?: number },
): string | null {
  const tested = MEASURES[id].noise.tested_with;
  const short = (have: number | undefined, least: number | undefined) =>
    least !== undefined && !((have ?? 0) >= least);
  if (
    of &&
    (short(of.vowelCategories, tested?.vowel_categories) ||
      short(of.sTokens, tested?.s_tokens))
  )
    return null;
  return noiseText(id);
}

/// A value of your result (`Cues` units) in the model's units; NaN when it cannot be.
export function toModel(id: M3Cue, v: number): number {
  switch (MEASURES[id].model) {
    case 'st':
      return v > 0 ? semitones(v, 100) : NaN;
    case 'ln':
      return v > 0 ? Math.log(v) : NaN;
    default:
      return v;
  }
}
/// A value in the model's units in the unit shown.
export function toDisplay(id: M3Cue, v: number): number {
  const { model, show = 1 } = MEASURES[id];
  if (model === 'st') return stToHz(v);
  return (model === 'ln' ? Math.exp(v) : v) * show;
}
/// A value in the unit shown, written out.
export function fmtCue(id: M3Cue, d: number): string {
  const { unit, decimals, signed } = MEASURES[id];
  const n = signed
    ? `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(decimals)}`
    : decimals
      ? d.toFixed(decimals)
      : String(Math.round(d));
  return unit ? `${n} ${unit}` : n;
}
