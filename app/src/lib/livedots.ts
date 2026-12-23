// The live resonance dots (docs/design/live-resonance.md, mockups/live-reso.html): one per vowel, what they are held against
// and when the voice gives none. Pure; no average is ever made of the dots.
import type { Goal } from './goal';
import { HOP_S, type Frame } from './livepitch';
import type { PresetId, TargetChoice } from './livetarget';
import { MAX_GAP_S } from './livetrace';

export interface Dot {
  /** The middle of the vowel (or of its piece), s from the start of the session, as the pitch frames count. */
  t: number;
  /** ln of the resonance scale. */
  v: number;
}

/** Preset resonance ranges, as scale (docs/design/live.md "Preset ranges"). */
export const RES_PRESETS: Record<PresetId, [number, number]> = {
  masc: [0.87, 0.98],
  andro: [0.98, 1.03],
  fem: [1.03, 1.15],
};

/** The lane's range, ln of the scale over its reference: the start, else the reference voice. */
export const DOT_DOMAIN: [number, number] = [Math.log(0.75), Math.log(1.34)];

export interface DotTarget {
  /** ln of the scale at the lane's zero. */
  ref: number;
  /** The zero is your start value. */
  start: boolean;
  /** A band instead of the start line, ln from `ref`. */
  band: { lo: number; hi: number; preset: PresetId | null } | null;
  /** The side of the start line the goal points to. */
  shade: 'above' | 'below' | null;
}

export function dotTarget(
  choice: TargetChoice,
  goal: Goal | null,
  startScale: number | null,
): DotTarget {
  const start = startScale !== null && startScale > 0;
  const ref = start ? Math.log(startScale) : 0;
  const band = (lo: number, hi: number, preset: PresetId | null) => ({
    lo: Math.log(lo) - ref,
    hi: Math.log(hi) - ref,
    preset,
  });
  const none = { ref, start, band: null, shade: null };
  if (choice.kind === 'preset')
    return { ...none, band: band(...RES_PRESETS[choice.id], choice.id) };
  const o = choice.kind === 'goal' ? goal?.obj?.sc : undefined;
  if (o?.o === 'target') return { ...none, band: band(o.lo, o.hi, null) };
  const shade = o?.o === 'raise' ? 'above' : o?.o === 'lower' ? 'below' : null;
  return { ...none, shade: start ? shade : null };
}

/** How long (s) the voice has gone on up to the newest frame, breaks of at most MAX_GAP_S bridged. */
export function voicedFor(frames: Frame[]): number {
  const newest = frames.at(-1)?.i ?? 0;
  let first = newest;
  for (let k = frames.length - 1; k >= 0; k--) {
    const f = frames[k];
    if ((first - f.i) * HOP_S > MAX_GAP_S + 1e-9) break;
    if (f.f > 0 && f.st !== 'gap') first = f.i;
  }
  return (newest - first) * HOP_S;
}

/** This long a voice without one dot asks for words. */
export const NEEDS_WORDS_S = 3;

/** `heardS`: how far (s of the session) the vowel labeller has listened; null while it is not there. */
export function needsWords(
  frames: Frame[],
  dots: Dot[],
  heardS: number | null,
): boolean {
  return (
    heardS !== null &&
    voicedFor(frames) >= NEEDS_WORDS_S &&
    heardS - (dots.at(-1)?.t ?? -Infinity) >= NEEDS_WORDS_S
  );
}

/** The lane in words, for a screen reader: one summary, never the dots. */
export function dotWords(
  dots: Dot[],
  target: DotTarget,
  ready: boolean,
): string {
  if (ready) return 'Resonance. Each vowel becomes a dot.';
  const n = dots.length;
  if (!n) return 'Resonance, no vowels in the last 10 seconds.';
  const head = `Resonance, last 10 seconds: ${n} ${n === 1 ? 'vowel' : 'vowels'}`;
  return target.start
    ? `${head}, ${dots.filter((d) => d.v > target.ref).length} brighter than your start.`
    : `${head}.`;
}
