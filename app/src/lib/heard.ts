// "Heard as" (docs/design/heard-range-2.md): where a voice lies between a typical masculine and a typical feminine one, and
// the range one take of it can land in. Position 0: both sides of the model fit equally; -1 and 1: typical voices. The map
// voices' results are precomputed out of fold (data/heard/map_heard.v1.json, merged into reference.json by
// scripts/prepare-data.mjs); your own recording's are computed here the same way (bench/mapheard/map_heard.py).
import { sigma_e } from '../../../bench/map_dimensions_frozen.json';
import {
  cholesky,
  llrScorer,
  scoreVector,
  typicalLlr,
  type M3Cue,
  type M3Model,
} from './m3';

export interface Range {
  lo: number;
  hi: number;
}
export interface Heard extends Range {
  /** This take (for a map voice, all its speech). */
  at: number;
}
/** Per voice, aligned with the reference table; `at`, `lo`, `hi` are null when less certain. */
export interface HeardTable {
  less: number[];
  at: (number | null)[];
  lo: (number | null)[];
  hi: (number | null)[];
}

/** A voice of the table: its result, null when less certain, undefined when the table has none. */
export function heardOf(
  t: HeardTable | undefined,
  i: number,
): Heard | null | undefined {
  if (!t || !(i >= 0 && i < t.less.length)) return undefined;
  const [at, lo, hi] = [t.at[i], t.lo[i], t.hi[i]];
  if (t.less[i] || at === null || lo === null || hi === null) return null;
  return { at, lo, hi };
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
/** The headline, from the range alone: where the bar lies against the middle mark. */
export function rangeTitle(r: Range): string {
  if (share(r) >= 50) return 'Wide range';
  if (r.lo > 0.2) return 'May sound feminine';
  if (r.hi < -0.2) return 'May sound masculine';
  const feminine = r.lo >= 0 ? 1 : r.hi <= 0 ? 0 : r.hi / (r.hi - r.lo);
  // a side is named alone only if the bar does not reach past the middle to the other one
  if (feminine >= 2 / 3 && r.lo >= -0.2) return 'Ambiguous to feminine';
  if (feminine <= 1 / 3 && r.hi <= 0.2) return 'Masculine to ambiguous';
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

/** The 5th to 95th percentile position of this recording's cues plus one session's cross-session error (Σ_e, frozen in
 *  bench/map_dimensions_frozen.json, in the model's standardised units), less-certain draws left out; null if none is left. */
export function takeSpan(
  m: M3Model,
  values: Record<M3Cue, number>,
  vLnS: number,
  sigma: number[][] = sigma_e,
): Range | null {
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
      let v = at[i];
      for (let j = 0; j <= i; j++) v += L[i][j] * z[n * k + j];
      x[i] = v;
    }
    const llr = llrOf(x);
    if (!Number.isNaN(llr)) kept[count++] = onSide(llr, typical);
  }
  if (!count) return null;
  const sorted = kept.subarray(0, count).sort();
  return { lo: quantile(sorted, 0.05), hi: quantile(sorted, 0.95) };
}

/** Your own recording: this take's position and the range. */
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
  return { at, ...(takeSpan(m, values, vLnS) ?? { lo: at, hi: at }) };
}
