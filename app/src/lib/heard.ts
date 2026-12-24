// "Heard as" (docs/design/heard-range-2.md): where a voice lies between a typical masculine and a typical feminine one, and
// the range one take of it can land in. Position 0: both sides of the model fit equally; -1 and 1: typical voices. The map
// voices' results are precomputed out of fold (data/reference/heard.json, joined into data/app/voices.json by
// data/reference/build.py); your own recording's are computed here the same way (bench/mapheard/map_heard.py).
import { take_error } from '../../../data/app/constants.json';
import {
  cholesky,
  llrScorer,
  scoreVector,
  typicalLlr,
  type M3Cue,
  type M3Model,
} from './m3';
import { WIDENING } from './voiceRange';

export interface Range {
  lo: number;
  hi: number;
}
export interface Heard extends Range {
  /** This take (for a map voice, all its speech). */
  at: number;
  /** The middle half of the takes (25th to 75th percentile of the same draws as the ends). */
  mid?: Range;
}
/** Per voice, aligned with the reference table; `at`, `lo`, `hi` are null when less certain. */
export interface HeardTable {
  less: number[];
  at: (number | null)[];
  lo: (number | null)[];
  hi: (number | null)[];
  /** The middle half: both columns or neither; for a voice, `at`, `lo`, `hi`, `q1`, `q3` are null together. */
  q1?: (number | null)[];
  q3?: (number | null)[];
}

/** A voice of the table: its result, null when less certain, undefined when the table has none. */
export function heardOf(
  t: HeardTable | undefined,
  i: number,
): Heard | null | undefined {
  if (!t || !(i >= 0 && i < t.less.length)) return undefined;
  const [at, lo, hi] = [t.at[i], t.lo[i], t.hi[i]];
  if (t.less[i] || at === null || lo === null || hi === null) return null;
  const q1 = t.q1?.[i];
  const q3 = t.q3?.[i];
  return typeof q1 === 'number' && typeof q3 === 'number'
    ? { at, lo, hi, mid: { lo: q1, hi: q3 } }
    : { at, lo, hi };
}

/** The range has both sides of the middle in it. */
export function crossesMiddle(t: HeardTable | undefined, i: number): boolean {
  const h = heardOf(t, i);
  return !!h && h.lo < 0 && h.hi > 0;
}

// ---------- the drawn scale ----------
/** The scale is drawn from -SCALE_END to SCALE_END. */
export const SCALE_END = 1.5;
/** A position as a percentage of the drawn scale, held to its ends. */
export const onScale = (x: number) =>
  ((Math.max(-SCALE_END, Math.min(SCALE_END, x)) + SCALE_END) /
    (2 * SCALE_END)) *
  100;
/** Per cent of the drawn scale a range covers. */
export const share = (r: Range) => Math.round(onScale(r.hi) - onScale(r.lo));

// ---------- words ----------
export function place(x: number): string {
  if (x < -1) return 'the masculine end';
  if (x < -0.2) return 'the masculine side';
  if (x <= 0.2) return 'ambiguous';
  return x <= 1 ? 'the feminine side' : 'the feminine end';
}
export function rangeText(r: Range): string {
  if (r.lo >= SCALE_END) return 'past the feminine end';
  if (r.hi <= -SCALE_END) return 'past the masculine end';
  const a = place(r.lo);
  const b = place(r.hi);
  return `${a === b ? a : `from ${a} to ${b}`}, ${share(r)} % of the scale`;
}
/** The part of the scale a position is in: -1 masculine, 0 ambiguous, 1 feminine. */
export const partOf = (x: number) => (x < -0.2 ? -1 : x > 0.2 ? 1 : 0);
/** The headline names the parts of the scale that the range covers; when it covers all three, the point decides. A range
 *  over half the scale or more says only that. */
export function rangeTitle(h: Heard): string {
  if (share(h) >= 50) return 'Wide range';
  const lo = partOf(h.lo);
  const hi = partOf(h.hi);
  if (lo === hi)
    return lo ? `May sound ${lo > 0 ? 'feminine' : 'masculine'}` : 'Ambiguous';
  const at = partOf(h.at);
  if (lo === 0 || (hi === 1 && at === 1)) return 'Ambiguous to feminine';
  if (hi === 0 || at === -1) return 'Masculine to ambiguous';
  return 'Ambiguous';
}
/** Your take and its range, for a screen reader. */
export const takeText = (h: Heard) =>
  `This take: ${place(h.at)}. Possible range: ${rangeText(h)}.`;

// ---------- your own recording ----------
const DRAWS = 2000;
const SEED = 20261222;

/** Seeded standard normals (mulberry32 and Box-Muller): the same recording always shows the same span. */
function normals(seed: number, n: number): Float64Array {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 2) {
    const r = Math.sqrt(-2 * Math.log(1 - uniform()));
    const t = 2 * Math.PI * uniform();
    out[i] = r * Math.cos(t);
    out[i + 1] = r * Math.sin(t);
  }
  return out;
}

/** A log-likelihood ratio on the scale: over the ratio a typical voice of that side gets with the same cues. */
const onSide = (llr: number, typical: { F: number; M: number }) =>
  llr / (llr >= 0 ? typical.F : typical.M);

/** The value at share `q` of the sorted values, linear between neighbours (numpy's default). */
function quantile(sorted: Float64Array, q: number): number {
  const at = q * (sorted.length - 1);
  const i = Math.floor(at);
  const next = sorted[Math.min(i + 1, sorted.length - 1)];
  return sorted[i] + (at - i) * (next - sorted[i]);
}

/** The 5th to 95th percentile position of this recording's cues plus one session's cross-session error (Σ_e, `take_error` of
 *  data/app/constants.json, in the model's standardised units, widened by `WIDENING`), and the middle half, less-certain
 *  draws left out; null if none is left. */
export function takeSpan(
  m: M3Model,
  values: Record<M3Cue, number>,
  vLnS: number,
  sigma: number[][] = take_error,
  widening = WIDENING,
): (Range & { mid: Range }) | null {
  const cues = m.cues as M3Cue[];
  const { center, scale } = m.standardisation;
  const k = cues.length;
  const L = cholesky(sigma);
  const at = cues.map((c, i) => (values[c] - center[i]) / scale[i]); // a missing cue (NaN) stays missing
  const llrOf = llrScorer(m, values, vLnS);
  const typical = typicalLlr(m, values, vLnS);
  const z = normals(SEED, DRAWS * k);
  const x = new Float64Array(k);
  const kept = new Float64Array(DRAWS);
  let count = 0;
  for (let n = 0; n < DRAWS; n++) {
    for (let i = 0; i < k; i++) {
      let v = 0;
      for (let j = 0; j <= i; j++) v += L[i][j] * z[n * k + j];
      x[i] = at[i] + widening * v;
    }
    const llr = llrOf(x);
    if (!Number.isNaN(llr)) kept[count++] = onSide(llr, typical);
  }
  if (!count) return null;
  const sorted = kept.subarray(0, count).sort();
  const between = (q: number) => ({
    lo: quantile(sorted, q),
    hi: quantile(sorted, 1 - q),
  });
  return { ...between(0.05), mid: between(0.25) };
}

/** Your own recording: this take's position, the range and its middle half. */
export function takeHeard(
  m: M3Model,
  values: Record<M3Cue, number>,
  vLnS: number,
): Heard {
  const at = onSide(
    scoreVector(m, values, vLnS).llr,
    typicalLlr(m, values, vLnS),
  );
  // every draw less certain: nothing to spread, so only the take is marked
  return {
    at,
    ...(takeSpan(m, values, vLnS) ?? {
      lo: at,
      hi: at,
      mid: { lo: at, hi: at },
    }),
  };
}
