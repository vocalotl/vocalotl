// The shape of a result of dsp.wasm `vl_analyze` (crates/dsp/src/analysis.rs `to_json`), checked on every fresh analysis:
// exact keys, finite numbers, empty (null) only where there is nothing to measure. A renamed or missing field throws here
// instead of reaching a screen as `undefined`. Saved results are checked the same way (parseSaved.ts).
import { F0_FRAME_S, MIN_VOICED_S } from './measures';
import type { AnalysisJson } from './dsp';

/** Returns what is wrong with a value, or nothing. */
export type Check = (v: unknown, at: string) => void;

export const fail = (at: string, what: string): never => {
  throw new Error(`analysis: ${at} ${what}`);
};
export const num: Check = (v, at) => {
  if (!Number.isFinite(v)) fail(at, 'is not a finite number');
};
export const empty: Check = (v, at) => {
  if (v !== null) num(v, at);
};
export const positive: Check = (v, at) => {
  num(v, at);
  if ((v as number) <= 0) fail(at, 'is not above zero');
};
/** Empty (null, or NaN as a result holds it) or what `check` asks. */
export const orEmpty =
  (check: Check): Check =>
  (v, at) => {
    if (v !== null && !Number.isNaN(v)) check(v, at);
  };
/** A pitch statistic: empty only with too little voice for a pitch number. */
export const pitchStat = (voicedSeconds: number, check: Check): Check =>
  voicedSeconds >= MIN_VOICED_S ? check : orEmpty(check);
/** A range: two values of `of`, the low one first. */
export const range =
  (of: Check): Check =>
  (v, at) => {
    list(of, 2)(v, at);
    const [lo, hi] = v as [number | null, number | null];
    if (lo !== null && hi !== null && lo > hi) fail(at, 'is reversed');
  };
export const count: Check = (v, at) => {
  if (!Number.isInteger(v) || (v as number) < 0) fail(at, 'is not a count');
};
export const text: Check = (v, at) => {
  if (typeof v !== 'string') fail(at, 'is not text');
};
export const bool: Check = (v, at) => {
  if (typeof v !== 'boolean') fail(at, 'is not true or false');
};
export const list =
  (of: Check, length?: number): Check =>
  (v, at) => {
    if (!Array.isArray(v) || (length !== undefined && v.length !== length))
      fail(at, 'is not a list of the expected length');
    (v as unknown[]).forEach((x, i) => of(x, `${at}[${i}]`));
  };
/** Exactly these keys; the `optional` ones may be absent. */
export const object = (
  v: unknown,
  at: string,
  fields: Record<string, Check>,
  optional: Record<string, Check> = {},
) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    fail(at, 'is not an object');
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o))
    if (!(k in fields) && !(k in optional)) fail(`${at}.${k}`, 'is unknown');
  for (const [k, check] of Object.entries(fields)) {
    if (!(k in o)) fail(`${at}.${k}`, 'is missing');
    check(o[k], `${at}.${k}`);
  }
  for (const [k, check] of Object.entries(optional))
    if (k in o) check(o[k], `${at}.${k}`);
  return o;
};

/** One F0 summary. Its statistics may be empty only with too little voice for a pitch number. */
const pitch: Check = (v, at) => {
  const voiced =
    Number((v as { n_uncensored?: number } | null)?.n_uncensored) * F0_FRAME_S;
  const stat = pitchStat(voiced, num);
  object(
    v,
    at,
    {
      median_hz: pitchStat(voiced, positive),
      median_st_re100: stat,
      p90_st_re100: stat,
      sd_st: stat,
      voiced_frac: num,
      n_voiced: count,
      n_uncensored: count,
      creak_frac: num,
      hum_frac: num,
    },
    { track: list(num) },
  );
};

const hum: Check = (v, at) =>
  void object(v, at, {
    found: bool,
    mains_hz: empty,
    n_blocks: count,
    p_value: num,
    freq_hz: empty,
    level_db: empty,
    line_db: list(empty),
    n_hit_blocks: count,
  });

/** The resonance scale and its range are empty only when no vowel could be used, or none gave a value (a whisper). */
const formants: Check = (v, at) => {
  const f = v as { tokens_used?: unknown; n_values?: unknown } | null;
  const scale = f?.tokens_used === 0 || f?.n_values === 0 ? empty : positive;
  object(
    v,
    at,
    {
      method: text,
      criterion: text,
      ceilings: list(num),
      scores: list(empty),
      ceiling: num,
      scale,
      scale_ci95: range(scale),
      scale_ci95_raw: list(scale, 2),
      ci_inflation: num,
      ceiling_weights: list(empty),
      n_eff_ceilings: empty,
      norms: text,
      tokens_used: count,
      tokens_skipped: count,
      frames_tracked: count,
      n_values: count,
    },
    { scale_m0avg: empty },
  );
};

const weight: Check = (v, at) =>
  void object(v, at, {
    h1h2_db_uncorrected: empty,
    cpps_db: empty,
    n_tokens: count,
    h1h2_star_db: empty,
    h2h4_star_db: empty,
    h1a3_star_db: empty,
    h2h4_db_uncorrected: empty,
    n_frames: count,
    n_frames_corrected: count,
    formant_ceiling_hz: empty,
    correction: text,
    n_frames_h2h4_star: count,
    n_frames_h1a3_star: count,
    cpps_praat_vowels_db: empty,
    cpps_praat_vowels_frames: count,
    cpps_praat_fit: (x, p) => {
      if (x !== null) text(x, p);
    },
  });

const cues: Check = (v, at) =>
  void object(v, at, {
    f2_norm_median: empty,
    vowel_dispersion: empty,
    vowel_hull_area: empty,
    vowel_n_categories: count,
    s_peak_hz_median: orEmpty(positive),
    s_cog_hz_median: empty,
    s_n_tokens: count,
    s_peak_edge_frac: empty,
  });

/** The parsed JSON of `vl_analyze`: a result of exactly this shape, or `{error}`. Anything else throws. */
export function parseAnalysis(json: unknown): AnalysisJson {
  if (typeof json === 'object' && json !== null && 'error' in json) {
    object(json, 'result', { error: text });
    return json as AnalysisJson;
  }
  object(json, 'result', {
    duration_s: num,
    sample_rate: count,
    f0: pitch,
    f0_variants: (v, at) =>
      void object(v, at, {
        all_raw: pitch,
        gated_raw: pitch,
        gated_clean: pitch,
      }),
    hum,
    formants,
    weight,
    cues,
  });
  return json as AnalysisJson;
}
