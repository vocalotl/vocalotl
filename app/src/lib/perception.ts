// M3c: what the perception estimate shows (pure). Range and wording, the seven cues quantified (value, likely range, pull,
// effect in one recording, noise band), the "less certain" detail. The model itself is `m3.ts`; nothing here feeds goals,
// progress verdicts, Home or `change.ts`. Nothing here is sent anywhere.
import { stToHz } from './units';
import type { AnalysisResult, Cues } from './analysis';
import { bandCut, REASON_TEXT } from './quality';
import {
  cueVector,
  estimateM3,
  type M3Cue,
  type M3Input,
  type M3Model,
  type M3Result,
} from './m3';
import { rangeTitle, takeHeard, type Heard } from './heard';

// ---------- noise bands (the smallest change between two recordings that is more than noise) ----------
/// One place for every noise band. Sources:
///  - pitch 3.8 st and resonance 7.6 %: `change.ts` (SDC_F0_REL, SDC_SCALE_REL; docs/research/pitch-sdc-locked-results.md);
///  - f0_p90 6.8 st, f0_sd 2.6 st, f2n 0.11, /s/ peak x/÷ 1.24, vowel spread 0.14: docs/research/cue-repeatability-results.md
///    (the five cues that failed the registered repeatability criterion; they carry the Experimental badge).
export const NOISE_BAND = {
  f0_med: { text: '3.8 st', experimental: false },
  f0_p90: { text: '6.8 st', experimental: true },
  f0_sd: { text: '2.6 st', experimental: true },
  ln_s: { text: '7.6 %', experimental: false },
  f2n: { text: '0.11', experimental: true },
  ln_speak: { text: '×/÷ 1.24', experimental: true },
  vdisp: { text: '0.14', experimental: true },
} as const satisfies Record<M3Cue, { text: string; experimental: boolean }>;

// ---------- bands ----------
/// Names of the five probability bands, in the evidence tables.
export const BAND_TITLE = [
  'May sound masculine',
  'May lean masculine',
  'Could be either',
  'May lean feminine',
  'May sound feminine',
] as const;

// ---------- cues ----------
export type IconKey =
  | 'audio-lines'
  | 'trending-up'
  | 'activity'
  | 'waves'
  | 'scan-search'
  | 'audio-waveform'
  | 'move-horizontal';

export interface CueMeta {
  id: M3Cue;
  name: string;
  icon: IconKey;
  /** +1: a higher value pulls toward feminine; 0: no steady direction. */
  pull: 1 | 0;
  /** Plain explanation (behind a tap on the cues page). */
  what: string;
  /** Why the cue may be missing. */
  missing: string;
}

export const CUES: CueMeta[] = [
  {
    id: 'f0_med',
    name: 'Pitch',
    icon: 'audio-lines',
    pull: 1,
    what: 'Middle pitch of your voiced speech. Same as the Pitch tile.',
    missing: 'Under 2 s of voiced speech.',
  },
  {
    id: 'f0_p90',
    name: 'Upper pitch',
    icon: 'trending-up',
    pull: 1,
    what: 'Pitch in your highest 10 %. Same as “highest 10 % above” in the Pitch tile.',
    missing: 'Under 2 s of voiced speech.',
  },
  {
    id: 'f0_sd',
    name: 'Pitch variation',
    icon: 'activity',
    pull: 0,
    what: 'How much your pitch moves, in semitones. Livelier speech is larger.',
    missing: 'Under 2 s of voiced speech.',
  },
  {
    id: 'ln_s',
    name: 'Resonance',
    icon: 'waves',
    pull: 1,
    what: 'Vocal tract size from the vowels. 100 % is the reference voice; higher is a shorter tract. Same as the Resonance tile.',
    missing: 'No usable range for the resonance.',
  },
  {
    id: 'f2n',
    name: 'Vowel brightness',
    icon: 'scan-search',
    pull: 1,
    what: 'Second formant of your vowels against a reference voice (0 = reference). Brighter is positive.',
    missing: 'Too few clear vowels.',
  },
  {
    id: 'ln_speak',
    name: '“s” brightness',
    icon: 'audio-waveform',
    pull: 1,
    what: 'Where the hiss of your “s” is loudest, in kHz. Sharper is higher.',
    missing: 'No clear “s” sounds, or noise covered them.',
  },
  {
    id: 'vdisp',
    name: 'Vowel spread',
    icon: 'move-horizontal',
    pull: 1,
    what: 'How far apart your vowels are. A weak cue.',
    missing: 'Too few different vowels were clear (at least 5 are needed).',
  },
];

/// A cue value in the unit shown. `model` values are in the model's units (see `cueVector`).
export function toDisplay(id: M3Cue, v: number): number {
  switch (id) {
    case 'f0_med':
    case 'f0_p90':
      return stToHz(v);
    case 'ln_s':
      return Math.exp(v) * 100; // % of the reference
    case 'ln_speak':
      return Math.exp(v) / 1000; // kHz
    default:
      return v;
  }
}
export function fmtCue(id: M3Cue, d: number): string {
  switch (id) {
    case 'f0_med':
    case 'f0_p90':
      return `${Math.round(d)} Hz`;
    case 'f0_sd':
      return `${d.toFixed(1)} st`;
    case 'ln_s':
      return `${Math.round(d)} %`;
    case 'f2n':
      return `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}`;
    case 'ln_speak':
      return `${d.toFixed(1)} kHz`;
    default:
      return d.toFixed(2);
  }
}

// ---------- likely range ----------
const Phi = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));
function erf(x: number) {
  // Abramowitz-Stegun 7.1.26 (max error 1.5e-7)
  const s = Math.sign(x);
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-x * x);
  return s * y;
}

/// The middle 90 % (5th to 95th percentile) of the model's reference voices for one cue: the female and male class Gaussians
/// of the frozen model, weighted equally, in the unit shown. Not a histogram of any dataset.
export function likelyRange(
  m: M3Model,
  id: M3Cue,
): { lo: number; hi: number; min: number; max: number } {
  const i = (m.cues as M3Cue[]).indexOf(id);
  const { center, scale } = m.standardisation;
  const mu = [0, 1].map((k) => m.classes.mu[k][i]);
  const sd = [0, 1].map((k) => Math.sqrt(m.classes.sigma[k][i][i]));
  const q = (p: number) => {
    let lo = -30;
    let hi = 30;
    for (let n = 0; n < 80; n++) {
      const mid = (lo + hi) / 2;
      const cdf =
        0.5 * Phi((mid - mu[0]) / sd[0]) + 0.5 * Phi((mid - mu[1]) / sd[1]);
      if (cdf < p) lo = mid;
      else hi = mid;
    }
    return ((lo + hi) / 2) * scale[i] + center[i];
  };
  const lo = toDisplay(id, q(0.05));
  const hi = toDisplay(id, q(0.95));
  const pad = (hi - lo) * 0.6;
  return { lo, hi, min: lo - pad, max: hi + pad };
}

// ---------- effect of a cue in one recording ----------
/// Leave-one-out log-likelihood ratio (nats, F over M) thresholds for the words: under 0.5 little or no effect, then
/// a little (< 2), some (< 5), a lot.
export function effectOf(llr: number | undefined): {
  dir: -1 | 0 | 1;
  mag: 0 | 1 | 2 | 3;
} {
  if (llr === undefined || !Number.isFinite(llr)) return { dir: 0, mag: 0 };
  const a = Math.abs(llr);
  const mag = a < 0.5 ? 0 : a < 2 ? 1 : a < 5 ? 2 : 3;
  return { dir: mag === 0 ? 0 : llr > 0 ? 1 : -1, mag };
}
const MAG_WORD = { 1: 'a little', 2: 'some', 3: 'a lot' } as const;
export function effectWords(e: { dir: number; mag: number }): string {
  return e.mag === 0
    ? 'Little or no effect'
    : `${MAG_WORD[e.mag as 1 | 2 | 3]} toward ${e.dir > 0 ? 'feminine' : 'masculine'}`;
}
export const PULL_WORDS = {
  1: 'Higher pulls feminine',
  0: 'No steady direction',
} as const;

// ---------- one recording ----------
export interface CueView {
  meta: CueMeta;
  missing: boolean;
  /** Display value (unit shown); NaN when missing. */
  value: number;
  text: string;
  range: { lo: number; hi: number; min: number; max: number };
  rangeText: [string, string];
  effect: { dir: -1 | 0 | 1; mag: 0 | 1 | 2 | 3 };
  noise: string;
  experimental: boolean;
}

export type PerceptionView =
  | {
      kind: 'estimate';
      heard: Heard;
      title: string;
      cues: CueView[];
      top: CueView[];
      missing: CueView[];
      modelSha: string;
    }
  | {
      kind: 'less';
      unusual: { name: string; icon: IconKey; text: string; tag: string }[];
      cues: CueView[];
      modelSha: string;
    }
  | { kind: 'short' | 'noisy' | 'band'; voicedS: number; modelSha: string };

/** Your result on the map: the estimate, null when less certain, 'band' when the microphone cut off the high sounds. */
export type YourHeard = Heard | null | 'band';

/** Why there is no estimate for a recording with a cut band: the short words, and the sentence. */
export const BAND_NO_ESTIMATE = {
  title: REASON_TEXT.band,
  text: 'This microphone cuts off high sounds, so we can’t estimate this.',
} as const;

export function toInput(c: Cues): M3Input {
  return c;
}

function view(
  m: M3Model,
  r: M3Result & { status: 'ok' },
  values: Record<M3Cue, number>,
): CueView[] {
  return CUES.map((meta) => {
    const raw = values[meta.id];
    const missing = !Number.isFinite(raw);
    const value = missing ? NaN : toDisplay(meta.id, raw);
    const range = likelyRange(m, meta.id);
    return {
      meta,
      missing,
      value,
      text: missing ? '' : fmtCue(meta.id, value),
      range,
      rangeText: [fmtCue(meta.id, range.lo), fmtCue(meta.id, range.hi)],
      effect: missing
        ? { dir: 0, mag: 0 }
        : effectOf(r.cueContributions[meta.id]),
      noise: NOISE_BAND[meta.id].text,
      experimental: NOISE_BAND[meta.id].experimental,
    };
  });
}

/// What to show for a recording: the only way from a recording to the estimate, for every screen. A recording whose band is
/// cut gets none: the model was not tested on it. The unusable case is "short" when the pitch lacks 2 s of voicing, else "noisy"
/// (the model needs at least `min_core_cues` of its 7 cues).
export function perceptionView(
  m: M3Model,
  result: Pick<AnalysisResult, 'cues' | 'checks'>,
): PerceptionView {
  const { cues } = result;
  const modelSha = m.provenance.params_sha256;
  if (bandCut(result.checks?.findings ?? []))
    return { kind: 'band', voicedS: cues.f0VoicedSeconds, modelSha };
  const r = estimateM3(m, toInput(cues));
  const { values, vLnS } = cueVector(toInput(cues), m);
  if (r.status === 'unusable') {
    const short = !(cues.f0VoicedSeconds >= m.f0_min_voiced_s);
    return {
      kind: short ? 'short' : 'noisy',
      voicedS: cues.f0VoicedSeconds,
      modelSha,
    };
  }
  const cv = view(m, r, values);
  if (r.lessCertain) {
    // The cues furthest from what both classes expect (|z| > 2 under the class that fits better), at most two.
    const { center, scale } = m.standardisation;
    const unusual = cv
      .filter((c) => !c.missing)
      .map((c) => {
        const i = (m.cues as M3Cue[]).indexOf(c.meta.id);
        const x = (values[c.meta.id] - center[i]) / scale[i];
        const z = Math.min(
          ...[0, 1].map(
            (k) =>
              Math.abs(x - m.classes.mu[k][i]) /
              Math.sqrt(m.classes.sigma[k][i][i]),
          ),
        );
        return { c, z, x, i };
      })
      .filter((u) => u.z > 2)
      .sort((a, b) => b.z - a.z)
      .slice(0, 2)
      .map((u) => ({
        name: u.c.meta.name,
        icon: u.c.meta.icon,
        text: u.c.text,
        tag:
          u.x > Math.max(m.classes.mu[0][u.i], m.classes.mu[1][u.i])
            ? 'Above most'
            : 'Below most',
      }));
    return { kind: 'less', unusual, cues: cv, modelSha };
  }
  const sorted = cv
    .filter((c) => !c.missing)
    .sort((a, b) => b.effect.mag - a.effect.mag);
  const heard = takeHeard(m, values, vLnS);
  return {
    kind: 'estimate',
    heard,
    title: rangeTitle(heard),
    cues: cv,
    top: sorted.slice(0, 3),
    missing: cv.filter((c) => c.missing),
    modelSha,
  };
}

/// Position (0..100) of a value on a cue's drawn axis, kept 2..98 so the marker stays visible.
export const posOf = (range: { min: number; max: number }, v: number) =>
  Math.min(98, Math.max(2, ((v - range.min) / (range.max - range.min)) * 100));
