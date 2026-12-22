// "Heard as" (docs/design/map-heard.md): the perception band of a voice and the span one take of it can land in. The map
// voices' results are precomputed out of fold (data/heard/map_heard.v1.json, merged into reference.json by
// scripts/prepare-data.mjs); your own recording's span is computed here the same way (bench/mapheard/map_heard.py).
import { sigma_e } from '../../../bench/map_dimensions_frozen.json';
import { bandScorer, type M3Cue, type M3Model } from './m3';
import { BAND_SHORT, type Band } from './perception';

export interface Span {
  lo: Band;
  hi: Band;
}
export interface Heard extends Span {
  band: Band;
}
/** Per voice, aligned with the reference table. `lo` / `hi` are -1 where no span could be drawn (less certain). */
export interface HeardTable {
  band: number[];
  less: number[];
  lo: number[];
  hi: number[];
}

/** A voice of the table: its result, null when less certain, undefined when the table has none. */
export function heardOf(
  t: HeardTable | undefined,
  i: number,
): Heard | null | undefined {
  if (!t || !(i >= 0 && i < t.band.length)) return undefined;
  if (t.less[i] || t.band[i] < 0 || t.lo[i] < 0) return null;
  return { band: t.band[i] as Band, lo: t.lo[i] as Band, hi: t.hi[i] as Band };
}

/** One of the three middle bands (and not less certain). */
export function inBetween(t: HeardTable | undefined, i: number): boolean {
  const h = heardOf(t, i);
  return !!h && h.band >= 1 && h.band <= 3;
}

const low = (b: Band) => BAND_SHORT[b].toLowerCase();

export function spanText(h: Heard): string {
  if (h.lo === h.hi)
    return h.lo === h.band ? 'one take: same' : `one take: ${low(h.lo)}`;
  return `one take: ${low(h.lo)} to ${low(h.hi)}`;
}
/** The whole result in words, for the places that draw it as mini steps. */
export const heardText = (h: Heard | null) =>
  h ? `${BAND_SHORT[h.band]}, ${spanText(h)}` : 'Less certain';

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

function cholesky(a: number[][]): number[][] {
  const l = a.map((r) => r.map(() => 0));
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j <= i; j++) {
      let s = a[i][j];
      for (let k = 0; k < j; k++) s -= l[i][k] * l[j][k];
      l[i][j] = i === j ? Math.sqrt(s) : s / l[j][j];
    }
  return l;
}

/** The 5th to 95th percentile band of this recording's cues plus one session's cross-session error (Σ_e, frozen in
 *  bench/map_dimensions_frozen.json, in the model's standardised units), less-certain draws left out; null if none is left. */
export function takeSpan(
  m: M3Model,
  values: Record<M3Cue, number>,
  vLnS: number,
  sigma: number[][] = sigma_e,
): Span | null {
  const cues = m.cues as M3Cue[];
  const { center, scale } = m.standardisation;
  const k = cues.length;
  const L = cholesky(sigma);
  const at = cues.map((c, i) => (values[c] - center[i]) / scale[i]); // a missing cue (NaN) stays missing
  const band = bandScorer(m, values, vLnS);
  const z = normals(SEED, DRAWS * k);
  const x = new Float64Array(k);
  const count = [0, 0, 0, 0, 0];
  let kept = 0;
  for (let n = 0; n < DRAWS; n++) {
    for (let i = 0; i < k; i++) {
      let v = at[i];
      for (let j = 0; j <= i; j++) v += L[i][j] * z[n * k + j];
      x[i] = v;
    }
    const b = band(x);
    if (b < 0) continue;
    count[b]++;
    kept++;
  }
  if (!kept) return null;
  /** The band of the draw at `rank` when the kept draws are in order. */
  const ranked = (rank: number) => {
    let b = 0;
    for (let seen = count[0]; seen <= rank; seen += count[b]) b++;
    return b as Band;
  };
  return {
    lo: ranked(Math.floor(0.05 * (kept - 1))),
    hi: ranked(Math.ceil(0.95 * (kept - 1))),
  };
}
