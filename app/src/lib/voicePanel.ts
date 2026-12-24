// The numbers of the map's voice panel: a map voice's seven measurements (data/app/voices.json), yours from your latest
// result, and your difference from the voice. Names, units and decimals are data/measures.json's (lib/measures.ts). A
// value that is left out is null: nothing is filled in for it.
import shapes from '../../../data/app/shapes.json';
import type { Cues } from './analysis';
import {
  CUE_IDS,
  MEASURES,
  MIN_VOICED_S,
  TEXT,
  fmtCue,
  toModel,
} from './measures';
import { heardUse, resonanceOf, type Quality } from './quality';
import type { Reference } from './reference';
import type { M3Cue } from './m3';
import { spreadOf, type Spread } from './voiceRange';

/** Values in the units of your own result (`Cues`); null where there is none. */
export type Values = Record<M3Cue, number | null>;

export const voiceValues = (ref: Reference, i: number): Values =>
  Object.fromEntries(
    CUE_IDS.map((id) => [id, ref.values?.[id][i] ?? null]),
  ) as Values;

export interface Yours {
  values: Values;
  /** Measured, but the recording cannot be compared by it ("Not compared"); its value is left out. */
  rejected: M3Cue[];
}

/** Your values from a recording: only what the recording can be measured by. A rejected resonance
 *  (docs/design/bad-recordings.md) and the "s" that `heardUse` leaves out are rejected, and pitch needs its voiced speech. */
export function yourValues(result: {
  cues: Cues;
  quality?: Quality;
  checks?: Parameters<typeof heardUse>[0]['checks'];
  passage: Parameters<typeof heardUse>[0]['passage'];
}): Yours {
  const { cues } = result;
  const voiced = cues.f0VoicedSeconds >= MIN_VOICED_S;
  const rejected: M3Cue[] = [];
  if (resonanceOf(result).why) rejected.push('ln_s');
  rejected.push(...heardUse(result).leftOut);
  const values = Object.fromEntries(
    CUE_IDS.map((id) => {
      const { app, least } = MEASURES[id];
      const v = cues[app as keyof Cues] as unknown;
      const out =
        typeof v !== 'number' ||
        !Number.isFinite(toModel(id, v)) ||
        (least?.voiced_s !== undefined && !voiced) ||
        rejected.includes(id);
      return [id, out ? null : v];
    }),
  ) as Values;
  return { values, rejected };
}

/** A value in the unit shown, rounded as it is written; NaN for none. */
export function shownNumber(id: M3Cue, value: number | null): number {
  if (value === null || !Number.isFinite(toModel(id, value))) return NaN;
  const { show = 1, decimals } = MEASURES[id];
  const x = value * show;
  // rounded as `fmtCue` writes it
  return decimals ? Number(x.toFixed(decimals)) : Math.round(x);
}

/** The words of each measurement: which way a difference points, its unit said aloud, and what it is. A measurement
 *  without a unit says nothing as a bare number, so it is put in words. */
const WORDS: Record<
  M3Cue,
  { less: string; more: string; spoken?: string; means: string }
> = {
  f0_med: {
    less: 'lower',
    more: 'higher',
    spoken: 'hertz',
    means: 'How high the voice is.',
  },
  f0_p90: {
    less: 'lower',
    more: 'higher',
    spoken: 'hertz',
    means: 'How high the voice goes in its highest moments.',
  },
  f0_sd: {
    less: 'less',
    more: 'more',
    spoken: 'semitones',
    means: 'How much the pitch moves up and down.',
  },
  ln_s: {
    less: 'darker',
    more: 'brighter',
    spoken: 'points',
    means:
      'How bright the voice sounds. Smaller throats and mouths sound brighter.',
  },
  f2n: {
    less: 'darker',
    more: 'brighter',
    means: 'How bright the vowels sound. 0 is our reference voice.',
  },
  ln_speak: {
    less: 'darker',
    more: 'brighter',
    spoken: 'kilohertz',
    means: 'How sharp the “s” sounds are.',
  },
  vdisp: {
    less: 'narrower',
    more: 'wider',
    means: 'How different the vowels are from each other.',
  },
};
/** The order of the panel's rows. */
const ORDER: M3Cue[] = [
  'f0_med',
  'ln_s',
  'f0_p90',
  'f2n',
  'ln_speak',
  'f0_sd',
  'vdisp',
];
/** The unit as the panel writes it. */
const unitOf = (id: M3Cue) =>
  MEASURES[id].unit === 'st' ? 'semitones' : MEASURES[id].unit;
/** A shown number written without its unit. */
const bare = (id: M3Cue, shown: number) => {
  const { unit } = MEASURES[id];
  const text = fmtCue(id, shown);
  return unit ? text.slice(0, -unit.length - 1) : text;
};
const withUnit = (id: M3Cue, shown: number) =>
  [bare(id, shown), unitOf(id)].filter(Boolean).join(' ');

export interface Difference {
  /** The voice minus you, from the two values as shown. */
  n: number;
  /** Signed, in the measurement's unit ("+44 Hz", "±0 %"; semitones without the word); '' for a measurement without a
   *  unit. */
  text: string;
  /** For a screen reader: "44 hertz higher than you", "the same as you". */
  spoken: string;
}

export function difference(
  id: M3Cue,
  voice: number | null,
  you: number | null,
): Difference | null {
  const { unit, decimals } = MEASURES[id];
  const d = shownNumber(id, voice) - shownNumber(id, you);
  if (!Number.isFinite(d)) return null;
  const n = Number(d.toFixed(decimals)) || 0;
  const size = Math.abs(n).toFixed(decimals);
  const { less, more, spoken } = WORDS[id];
  const sign = n > 0 ? '+' : n < 0 ? '−' : '±';
  return {
    n,
    text: spoken
      ? `${sign}${n ? size : 0}${unit && unit !== 'st' ? ` ${unit}` : ''}`
      : '',
    spoken: !n
      ? 'the same as you'
      : `${spoken ? `${size} ${spoken} ` : ''}${n > 0 ? more : less} than you`,
  };
}

/** A measurement without a unit, in words against the middle map voice: "About average" within half its noise limit,
 *  else the direction "than most". Null for a measurement that has a unit, and for no value. */
export function wordFor(id: M3Cue, value: number | null): string | null {
  const { less, more, spoken } = WORDS[id];
  if (spoken || value === null) return null;
  const middle = shapes.measurements[id].median.all;
  const g = (value - middle) / MEASURES[id].noise.value;
  if (Math.abs(g) <= 0.5) return 'About average';
  const word = g > 0 ? more : less;
  return `${word[0].toUpperCase()}${word.slice(1)} than most`;
}

/** One line of an opened row's table. */
export interface Take {
  who: 'This voice' | 'You';
  /** The value and its usual range as written, or why there is none. */
  value: string;
  range: string | null;
}

export interface PanelRow {
  id: M3Cue;
  name: string;
  /** The voice's value as written; null when it was not measured. */
  number: string | null;
  unit: string;
  /** The value in words, for a measurement without a unit. */
  word: string | null;
  diff: Difference | null;
  voice: Spread | null;
  you: Spread | null;
  takes: Take[];
  /** What the measurement is. */
  means: string;
  curves: (typeof shapes.measurements)[M3Cue];
  /** The full picture, said to a screen reader. */
  picture: string;
}

/** All seven rows. `you` is absent without a recording; `labels` off names no group. */
export function panelRows(
  ref: Reference,
  i: number,
  you?: Yours,
  labels = true,
): PanelRow[] {
  const voice = voiceValues(ref, i);
  return ORDER.map((id) => {
    const v = voice[id];
    const mine = you?.values[id] ?? null;
    const curves = shapes.measurements[id];
    const take = (who: Take['who'], value: number | null): Take => {
      const s = spreadOf(id, value);
      if (!s)
        return {
          who,
          value:
            who === 'You' && you?.rejected.includes(id)
              ? 'Not compared'
              : 'Not measured',
          range: null,
        };
      // the pitch variation's unit does not fit a narrow table; its row says it
      const write = id === 'f0_sd' ? bare : withUnit;
      return {
        who,
        value: write(id, shownNumber(id, value)),
        range: s.usual.map((x) => bare(id, x)).join(' to '),
      };
    };
    const { F, M } = curves.median;
    const typical = (x: number) => withUnit(id, shownNumber(id, x));
    const spread = spreadOf(id, v);
    return {
      id,
      name: TEXT[id].name,
      number: v === null ? null : bare(id, shownNumber(id, v)),
      unit: unitOf(id),
      word: wordFor(id, v),
      diff: difference(id, v, mine),
      voice: spread,
      you: spreadOf(id, mine),
      takes: [take('This voice', v), ...(you ? [take('You', mine)] : [])],
      means:
        WORDS[id].means +
        (id === 'ln_speak' && v === null
          ? ' High sounds are cut off in this voice’s recordings.'
          : ''),
      curves,
      picture:
        labels && F !== null && M !== null
          ? `Typical female voice ${typical(F)}, typical male voice ${typical(M)}.`
          : 'The spread of all voices on the map.',
    };
  });
}
