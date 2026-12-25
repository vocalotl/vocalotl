// M3c: what the perception estimate shows (pure). Range and wording, the seven cues quantified (value, likely range, pull,
// effect in one recording, noise band), the "less certain" detail. The model itself is `m3.ts`; nothing here feeds goals,
// progress verdicts, Home or `change.ts`. Nothing here is sent anywhere.
import {
  CUE_IDS,
  fmtCue,
  TEXT,
  toDisplay,
  type CueText,
  type IconKey,
} from './measures';
import type { AnalysisResult, Cues } from './analysis';
import { heardUse, REASON_TEXT, type NoEstimate } from './quality';
import {
  cueVector,
  estimateM3,
  type M3Cue,
  type M3Input,
  type M3Model,
  type M3Result,
} from './m3';
import { rangeTitle, takeHeard, type Heard } from './heard';

// ---------- cues ----------
export interface CueMeta extends CueText {
  id: M3Cue;
  /** +1: a higher value pulls toward feminine; 0: no steady direction. */
  pull: 1 | 0;
}

export const CUES: CueMeta[] = CUE_IDS.map((id) => ({
  id,
  ...TEXT[id],
  pull: id === 'f0_sd' ? 0 : 1,
}));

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
  /** Missing because the recording cannot give it (`heardUse`), not because it was not there. */
  leftOut: boolean;
  /** Display value (unit shown); NaN when missing. */
  value: number;
  text: string;
  range: { lo: number; hi: number; min: number; max: number };
  rangeText: [string, string];
  effect: { dir: -1 | 0 | 1; mag: 0 | 1 | 2 | 3 };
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
  | { kind: 'short' | 'noisy' | NoEstimate; voicedS: number; modelSha: string };

/** Your result on the map: the estimate, null when less certain, or why the recording allows none. */
export type YourHeard = Heard | null | NoEstimate;

/** The same for a recording with under 2 s of voiced speech. */
export const TOO_SHORT = {
  title: 'Too little speech',
  text: 'Read the whole passage.',
};

/** Why a recording allows no estimate: the short words, and the sentence. */
export const NO_ESTIMATE: Record<NoEstimate, { title: string; text: string }> =
  {
    band: {
      title: REASON_TEXT.band,
      text: 'This microphone cuts off high sounds, so we can’t estimate this.',
    },
    noise: {
      title: REASON_TEXT.noise,
      text: 'Too much background noise to estimate this.',
    },
    vowels: {
      title: REASON_TEXT['few-vowels'],
      text: 'Too few clear vowels to estimate this. Read a longer text.',
    },
  };

export function toInput(c: Cues): M3Input {
  return c;
}

function view(
  m: M3Model,
  r: M3Result & { status: 'ok' },
  values: Record<M3Cue, number>,
  leftOut: M3Cue[],
): CueView[] {
  return CUES.map((meta) => {
    const raw = values[meta.id];
    const missing = !Number.isFinite(raw);
    const value = missing ? NaN : toDisplay(meta.id, raw);
    const range = likelyRange(m, meta.id);
    return {
      meta,
      missing,
      leftOut: leftOut.includes(meta.id),
      value,
      text: missing ? '' : fmtCue(meta.id, value),
      range,
      rangeText: [fmtCue(meta.id, range.lo), fmtCue(meta.id, range.hi)],
      effect: missing
        ? { dir: 0, mag: 0 }
        : effectOf(r.cueContributions[meta.id]),
    };
  });
}

/// What to show for a recording: the only way from a recording to the estimate, for every screen. What the recording is
/// good for is decided by `heardUse`: it may allow no estimate, or one without the "s". The unusable case is "short" when
/// the pitch lacks 2 s of voicing, else "noisy" (the model needs at least `min_core_cues` of its 7 cues).
export function perceptionView(
  m: M3Model,
  result: Pick<AnalysisResult, 'cues' | 'checks' | 'passage'>,
): PerceptionView {
  const { cues } = result;
  const modelSha = m.provenance.params_sha256;
  const use = heardUse(result);
  if (use.none)
    return { kind: use.none, voicedS: cues.f0VoicedSeconds, modelSha };
  const input = toInput(cues);
  const used: M3Input = use.leftOut.includes('ln_speak')
    ? { ...input, sPeakHzMedian: null }
    : input;
  const r = estimateM3(m, used);
  const { values, vLnS } = cueVector(used, m);
  if (r.status === 'unusable') {
    const short = !(cues.f0VoicedSeconds >= m.f0_min_voiced_s);
    return {
      kind: short ? 'short' : 'noisy',
      voicedS: cues.f0VoicedSeconds,
      modelSha,
    };
  }
  const cv = view(m, r, values, use.leftOut);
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
  const heard = takeHeard(m, values, vLnS, use.factor);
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

/// What a cue's likely range (the middle 90 % of the model's reference voices) draws, with this recording marked.
export function likelyProps({ range, rangeText, value, text, meta }: CueView): {
  lo: number;
  hi: number;
  you: number | undefined;
  ends: [string, string];
  summary: string;
} {
  const pct = (v: number) => ((v - range.min) / (range.max - range.min)) * 100;
  const known = Number.isFinite(value);
  return {
    lo: pct(range.lo),
    hi: pct(range.hi),
    you: known ? posOf(range, value) : undefined,
    ends: rangeText,
    summary: `${meta.name}: likely range ${rangeText[0]} to ${rangeText[1]}.${known ? ` This recording: ${text}.` : ''}`,
  };
}
