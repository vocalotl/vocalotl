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
import { bandCut, resonanceOf, type Quality } from './quality';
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

/** Your values from a recording: only what the recording can be measured by. A rejected resonance and the "s" of a
 *  recording with the high sounds cut off are rejected (docs/design/bad-recordings.md), and pitch needs its voiced speech. */
export function yourValues(result: {
  cues: Cues;
  quality?: Quality;
  checks?: { findings?: Parameters<typeof bandCut>[0] };
}): Yours {
  const { cues } = result;
  const voiced = cues.f0VoicedSeconds >= MIN_VOICED_S;
  const rejected: M3Cue[] = [];
  if (resonanceOf(result).why) rejected.push('ln_s');
  if (bandCut(result.checks?.findings ?? [])) rejected.push('ln_speak');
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

/** The words of each measurement: which way a difference points, and its unit said aloud. A measurement without a unit
 *  says nothing as a bare number, so it is put in words. */
const WORDS: Record<M3Cue, { less: string; more: string; spoken?: string }> = {
  f0_med: { less: 'lower', more: 'higher', spoken: 'hertz' },
  f0_p90: { less: 'lower', more: 'higher', spoken: 'hertz' },
  f0_sd: { less: 'less', more: 'more', spoken: 'semitones' },
  ln_s: { less: 'darker', more: 'brighter', spoken: 'points' },
  f2n: { less: 'darker', more: 'brighter' },
  ln_speak: { less: 'darker', more: 'brighter', spoken: 'kilohertz' },
  vdisp: { less: 'narrower', more: 'wider' },
};

export interface Difference {
  /** The voice minus you, from the two values as shown. */
  n: number;
  /** Signed, in the measurement's unit ("+44 Hz", "±0 %"); '' for a measurement without a unit. */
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
    text: spoken ? `${sign}${n ? size : 0}${unit ? ` ${unit}` : ''}` : '',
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

export interface PanelRow {
  id: M3Cue;
  name: string;
  /** The voice's value as written; null when it was not measured. */
  text: string | null;
  /** The value in words, for a measurement without a unit. */
  word: string | null;
  voice: Spread | null;
  you: Spread | null;
  /** Your value is left out because the recording cannot be compared by it. */
  youRejected: boolean;
  diff: Difference | null;
}

/** All seven rows, in the model's order. `you` is absent without a recording. */
export function panelRows(ref: Reference, i: number, you?: Yours): PanelRow[] {
  const voice = voiceValues(ref, i);
  return CUE_IDS.map((id) => {
    const v = voice[id];
    const mine = you?.values[id] ?? null;
    return {
      id,
      name: TEXT[id].name,
      text: v === null ? null : fmtCue(id, shownNumber(id, v)),
      word: wordFor(id, v),
      voice: spreadOf(id, v),
      you: spreadOf(id, mine),
      youRejected: !!you?.rejected.includes(id),
      diff: difference(id, v, mine),
    };
  });
}
