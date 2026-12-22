// Live targets (M4c, docs/design/live.md). One shared target for the Live screen: your goal, a preset range, a custom
// range, or none. Pure functions; nothing here reads storage.
import type { Goal } from './goal';

export type PresetId = 'masc' | 'andro' | 'fem';
export const PRESET_IDS: PresetId[] = ['masc', 'andro', 'fem'];
export const PRESET_NAME: Record<PresetId, string> = {
  masc: 'Masculine',
  andro: 'Androgynous',
  fem: 'Feminine',
};
export const PRESET_SHORT: Record<PresetId, string> = {
  masc: 'Masc',
  andro: 'Andro',
  fem: 'Fem',
};

/**
 * Preset pitch ranges (Hz, median speaking pitch). Source: the 1,976 dev-fold reference speakers behind the map
 * (960 labelled F, 1,016 M; LibriSpeech and VCTK; locked test fold not used). Masculine and Feminine are the middle 80%
 * (10th to 90th percentile) of each group, as in `verdict()` of sessionview.ts; Androgynous is the gap between them.
 * Rounded outward to 5 Hz. Details: docs/design/live.md "Preset ranges".
 */
export const PITCH_PRESETS: Record<PresetId, [number, number]> = {
  masc: [95, 145],
  andro: [145, 170],
  fem: [170, 230],
};

/** The least the pitch axis shows (Hz, log scale); it widens to hold the target and the person's own pitch. */
export const PITCH_DOMAIN: [number, number] = [85, 250];

/**
 * The pitch axis for a target, before listening starts: the usual domain, widened to take in the target, the start pitch
 * (with room to move a third either way) and the person's own range, with a margin of `marginSt` semitones.
 */
export function axisFor(
  t: PitchTarget,
  startHz: number | null,
  own: [number, number] | null,
  marginSt = 2,
): [number, number] {
  let lo: number = PITCH_DOMAIN[0];
  let hi: number = PITCH_DOMAIN[1];
  const k = 2 ** (marginSt / 12);
  const take = (v: number) => {
    if (!Number.isFinite(v) || v <= 0) return;
    lo = Math.min(lo, v / k);
    hi = Math.max(hi, v * k);
  };
  if (t.kind === 'band') [t.lo, t.hi].forEach(take);
  if (t.kind === 'above' || t.kind === 'below')
    [t.start / 1.25, t.start * 1.25].forEach(take);
  if (startHz) take(startHz);
  own?.forEach(take);
  return [Math.floor(lo), Math.ceil(hi)];
}

/** A Custom pitch aim: Keep means near your usual pitch, one semitone either side. */
export type CustomAim = 'raise' | 'lower' | 'keep' | 'range' | 'off';
export const KEEP_ST = 1;
export interface CustomPitch {
  aim: CustomAim;
  lo: number;
  hi: number;
}
export const DEFAULT_CUSTOM: CustomPitch = { aim: 'range', lo: 165, hi: 200 };

export type TargetChoice =
  | { kind: 'goal' }
  | { kind: 'preset'; id: PresetId }
  | { kind: 'custom'; pitch: CustomPitch }
  | { kind: 'none' };

/** What the pitch is held against, ready to draw and to judge. */
export type PitchTarget =
  | { kind: 'band'; lo: number; hi: number; preset: PresetId | null }
  | { kind: 'above'; start: number }
  | { kind: 'below'; start: number }
  | { kind: 'none' };

export type PitchStatus =
  'in' | 'above' | 'below' | 'abovestart' | 'belowstart';
export const STATUS_TEXT: Record<PitchStatus, string> = {
  in: 'In range',
  above: 'Above range',
  below: 'Below range',
  abovestart: 'Above start',
  belowstart: 'Below start',
};

/** The words on the status pill (the longer STATUS_TEXT is for screen readers). */
export const PILL_TEXT: Record<PitchStatus, string> = {
  in: 'In range',
  above: 'Above',
  below: 'Below',
  abovestart: 'Above start',
  belowstart: 'Below start',
};

const around = (hz: number): [number, number] => {
  const k = 2 ** (KEEP_ST / 12);
  return [Math.round(hz / k), Math.round(hz * k)];
};

/** The goal's pitch part as a target; null when it has none (no goal, Explore, pitch ignored) or needs a start pitch it lacks. */
export function goalTarget(
  goal: Goal | null,
  startHz: number | null,
): PitchTarget | null {
  const o = goal?.obj?.f0;
  if (!o || o.o === 'ignore') return null;
  if (o.o === 'target')
    return { kind: 'band', lo: o.lo, hi: o.hi, preset: null };
  if (!startHz) return null;
  const s = Math.round(startHz);
  if (o.o === 'raise') return { kind: 'above', start: s };
  if (o.o === 'lower') return { kind: 'below', start: s };
  const [lo, hi] = around(startHz);
  return { kind: 'band', lo, hi, preset: null };
}

/** The target the screen opens on: the goal if it has a pitch part, else Feminine (docs/design/live.md, round 2 row 4). */
export function defaultChoice(
  goal: Goal | null,
  startHz: number | null,
): TargetChoice {
  return goalTarget(goal, startHz)
    ? { kind: 'goal' }
    : { kind: 'preset', id: 'fem' };
}

export function resolvePitch(
  choice: TargetChoice,
  goal: Goal | null,
  startHz: number | null,
): PitchTarget {
  if (choice.kind === 'none') return { kind: 'none' };
  if (choice.kind === 'goal')
    return goalTarget(goal, startHz) ?? { kind: 'none' };
  if (choice.kind === 'preset') {
    const [lo, hi] = PITCH_PRESETS[choice.id];
    return { kind: 'band', lo, hi, preset: choice.id };
  }
  const { aim, lo, hi } = choice.pitch;
  if (aim === 'off') return { kind: 'none' };
  if (aim === 'range')
    return lo > 0 && hi > lo
      ? { kind: 'band', lo, hi, preset: null }
      : { kind: 'none' };
  if (!startHz) return { kind: 'none' };
  if (aim === 'raise') return { kind: 'above', start: Math.round(startHz) };
  if (aim === 'lower') return { kind: 'below', start: Math.round(startHz) };
  const [a, b] = around(startHz);
  return { kind: 'band', lo: a, hi: b, preset: null };
}

export function pitchStatus(
  t: PitchTarget,
  hz: number | null,
): PitchStatus | null {
  if (hz === null || t.kind === 'none') return null;
  if (t.kind === 'above')
    return hz > t.start ? 'abovestart' : hz < t.start ? 'belowstart' : null;
  if (t.kind === 'below')
    return hz < t.start ? 'belowstart' : hz > t.start ? 'abovestart' : null;
  return hz < t.lo ? 'below' : hz > t.hi ? 'above' : 'in';
}

/** True when a reading counts as met: in the range, or on the right side of the start. */
export const isMet = (t: PitchTarget, hz: number): boolean => {
  const s = pitchStatus(t, hz);
  if (s === 'in') return true;
  return t.kind === 'above'
    ? s === 'abovestart'
    : t.kind === 'below'
      ? s === 'belowstart'
      : false;
};

/** Name shown on the target chip. */
export function choiceName(choice: TargetChoice, goal: Goal | null): string {
  if (choice.kind === 'goal') return goal?.name ?? 'Your goal';
  if (choice.kind === 'preset') return PRESET_NAME[choice.id];
  return choice.kind === 'custom' ? 'Custom' : 'No target';
}

/** The "middle" of the target for a tone to hear (geometric mean of a band, a step beyond the start for a direction). */
export function toneHz(t: PitchTarget, fallback = 190): number {
  if (t.kind === 'band') return Math.round(Math.sqrt(t.lo * t.hi));
  if (t.kind === 'above') return Math.round(t.start * 1.12);
  if (t.kind === 'below') return Math.round(t.start * 0.89);
  return fallback;
}

/** The share of voiced time in range (0 to 1), or null when nothing was voiced or there is no target. */
export function inRangeShare(
  t: PitchTarget,
  readings: number[],
): number | null {
  if (t.kind === 'none' || !readings.length) return null;
  return readings.filter((h) => isMet(t, h)).length / readings.length;
}
