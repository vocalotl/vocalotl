// Round 5 of the live pitch line: phrases that start an octave off (docs/research/prereg-live-pitch-round5.md).
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/eval5.ts WORK explore|confirm PRIVATE [frozen5.json]
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/eval5.ts --selftest [full]   (synthetic only)
// WORK holds the audio of fetch5.py. As round 4 (eval4.ts; items, measures and checks reused from eval2-4.ts): stage 1 runs the app's
// streaming tracker once per item, stage 2 the app's Classifier with each pipeline. The baseline is the shipped line with its 1 s cap
// (`floorWaitS`), written out in the baseline and in every candidate. New: what is drawn at the start of a phrase (`starts`), real
// octave leaps at a phrase start, speech already under way when the recording starts, and per-speaker sums with a bootstrap over
// speakers. PRIVATE (a directory outside the checkout) receives the per-speaker sums; nothing per speaker is printed or put in WORK's
// results5_<set>.json.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadDsp } from '../../app/src/lib/dsp.ts';
import { Classifier, PitchStream, type Frame, type Settings } from '../../app/src/lib/livepitch.ts';
import { added, glitchesOnScreen, med, settingsOf, type Cand, type Item, type Raw, type Shown, type Spec } from './eval2.ts';
import { score3, syllableItem, type Item3, type Scores3, type Syl } from './eval3.ts';
import { LEAD_S, glide, rng, steady, step, voice } from './synth.ts';

const RATE = 16000;
const OSC_RATE = 48000;

// ---------- pipelines ----------
const SHIPPED_SPEC: Spec = {
  theta: 0,
  marginDb: 10,
  minRun: 8,
  medianN: 1,
  oneEuro: { minCutoff: 0.5, beta: 10 },
  floorS: 1,
  floorRun: 5,
  seed: true,
  floorFirst: true,
  floorWaitS: 1,
  holdOct: 8,
  octRefS: 0.4,
  octRefN: 1,
  seedCheck: undefined, // named, so that a later change of the app's SETTINGS is not inherited
};
/** The baseline: the line on main when this round was registered (round 4's P10 with the 1 s cap on the wait for the floor). Pinned. */
export const SHIPPED: Cand = { label: 'shipped (P10 with the 1 s cap)', spec: SHIPPED_SPEC, changes: 0, gated: true };
/** The same without the cap, as scored in round 4. Compared with the baseline; never a candidate. */
export const NO_CAP: Cand = { label: 'shipped without the cap (P10 as scored in round 4)', spec: { ...SHIPPED_SPEC, floorWaitS: undefined }, changes: 0, gated: true };
/** The registered candidates, in tie order. Each differs from the baseline in `seedCheck` only. */
export const candidates5 = (): Cand[] =>
  (
    [
      [3, 12],
      [3, 10],
      [1, 12],
      [3, 15],
    ] as const
  ).map(([refS, leapRun]) => ({ label: `seed check: reference kept ${refS} s, ${leapRun} frames make a leap`, spec: { ...SHIPPED_SPEC, seedCheck: { refS, leapRun } }, changes: 1, gated: true }));

// ---------- run ----------
export interface Shown5 extends Shown {
  /** The frame number that was newest when frame i was first drawn (-1: never). */
  at: number[];
}
export function run5(raw: Raw, settings: Partial<Settings>): Shown5 {
  const cls = new Classifier(settings);
  const seen: Frame[] = [];
  const at: number[] = Array<number>(raw.f.length).fill(-1);
  let redraws = 0;
  for (let i = 0; i < raw.f.length; i++) {
    const r = cls.push(raw.f[i], raw.vp[i], raw.db[i]);
    for (let k = r ?? i; k <= i; k++) {
      const now = cls.frames[k];
      const was = seen[k];
      if (was && was.st !== 'gap' && (was.st !== now.st || was.f !== now.f)) redraws++;
      if (now.st !== 'gap' && at[k] < 0) at[k] = i;
      seen[k] = { ...now };
    }
  }
  const fr = cls.frames;
  return { frames: fr, y: fr.map((f) => (f.st === 'ok' ? f.f : 0)), flagged: fr.map((f) => f.st === 'unsure' || f.st === 'oct'), redraws, at };
}

// ---------- the start of a phrase ----------
const stv = (hz: number) => 12 * Math.log2(hz / 100);
export const octaveOff = (a: number, b: number) => {
  const d = Math.abs(stv(a) - stv(b));
  return Math.abs(d - 12) <= 1.5 || Math.abs(d - 24) <= 1.5;
};
const near = (a: number, b: number) => Math.abs(stv(a) - stv(b)) <= 1.5;
/** Frames at the start of a phrase that are looked at (250 ms: a wrong seed's 80 ms, the 80 ms flagged after it, and room). */
export const START_N = 25;
/** The start of a phrase: from frame `a`, the true pitch (Hz) of each frame, 0 where there is none. */
export interface Start {
  a: number;
  hz: number[];
}
/** Phrases of real speech, from offline pYIN of the clean audio. A phrase starts after at least 6 unvoiced frames (the gap after which
 *  the line starts afresh) and has at least 20 frames before the next such gap; its settled pitch is the median of its voiced frames
 *  10-39. A reference frame an octave or two (+-1.5 st) from the settled pitch within the first START_N frames is the reference's own
 *  onset error and is moved by whole octaves to it. Returns the starts and the corrected reference. */
export function phrases(ref: number[]): { starts: Start[]; ref: number[] } {
  const out = [...ref];
  const starts: Start[] = [];
  let i = 0;
  while (i < ref.length) {
    if (!(ref[i] > 0)) {
      i++;
      continue;
    }
    let end = i + 1; // one past the last voiced frame of the phrase
    for (let k = i + 1; k < ref.length && k - end <= 5; k++) if (ref[k] > 0) end = k + 1;
    if (end - i >= 20) {
      const v = ref.slice(i + 10, Math.min(end, i + 40)).filter((f) => f > 0);
      if (v.length >= 5) {
        const settled = med(v);
        for (let k = i; k < Math.min(end, i + START_N); k++) if (ref[k] > 0 && octaveOff(ref[k], settled)) out[k] = ref[k] * 2 ** Math.round((stv(settled) - stv(ref[k])) / 12);
        if (i >= 6) starts.push({ a: i, hz: out.slice(i, Math.min(end, i + START_N)) });
      }
    }
    i = end;
  }
  return { starts, ref: out };
}
/** What is drawn at the starts of phrases (sums, so they can be pooled and resampled). */
export interface StartSums {
  /** Phrases, and those with at least 3 frames drawn an octave off. */
  phrases: number;
  badPhrases: number;
  /** Frames with a true pitch in the first START_N, */
  n: number;
  /** of them drawn as a reading (solid) an octave or two off: the main measure; */
  wrong: number;
  /** of those, the tracker had read right (a wrong seed wrote over them; round 3's and 4's measure misses these); */
  over: number;
  /** read right by the tracker but flagged as an octave error; */
  lost: number;
  /** drawn as a reading within 1.5 st. */
  right: number;
  /** Phrases with something drawn, and the sum of their delays (frames from the phrase's first frame to the update that drew it). */
  shown: number;
  delay: number;
}
export const zero = (): StartSums => ({ phrases: 0, badPhrases: 0, n: 0, wrong: 0, over: 0, lost: 0, right: 0, shown: 0, delay: 0 });
export function starts(raw: Raw, s: Shown5, ph: Start[], into = zero(), delays: number[] = []): StartSums {
  for (const p of ph) {
    let bad = 0;
    let first = Infinity;
    p.hz.forEach((t, k) => {
      const i = p.a + k;
      if (!(t > 0) || i >= s.frames.length) return;
      into.n++;
      const fr = s.frames[i];
      if (fr.st !== 'gap') first = Math.min(first, s.at[i]);
      const rawRight = raw.f[i] > 0 && near(raw.f[i], t);
      if (fr.st === 'ok' && octaveOff(fr.f, t)) {
        into.wrong++;
        bad++;
        if (rawRight) into.over++;
      } else if (fr.st === 'ok' && near(fr.f, t)) into.right++;
      else if (fr.st === 'oct' && rawRight) into.lost++;
    });
    into.phrases++;
    if (bad >= 3) into.badPhrases++;
    if (Number.isFinite(first)) {
      into.shown++;
      into.delay += first - p.a;
      delays.push(first - p.a);
    }
  }
  return into;
}

// ---------- synthetic phrases ----------
/** A phrase from a to b (s) at hz; its first `errS` seconds are at `err`. */
export interface Ph {
  a: number;
  b: number;
  hz: number;
  err?: number;
  errS?: number;
}
const contour = (seq: Ph[]) => (t: number) => {
  for (const p of seq) if (t >= p.a && t < p.b) return p.err && t < p.a + p.errS! ? p.err : p.hz;
  return 0;
};
/** The e2e fake microphone's voice (eval3.ts `osc`) on any contour. */
export function osc5(c: (t: number) => number, seconds: number): Float32Array {
  let ph = 0;
  return Float32Array.from({ length: Math.round(seconds * OSC_RATE) }, (_, i) => {
    const f = c(i / OSC_RATE);
    ph += f / OSC_RATE;
    if (!(f > 0)) return 0;
    let v = 0;
    for (let h = 1; h <= 8; h++) v += Math.sin(2 * Math.PI * h * ph) / h;
    return (0.2 * v) / 1.53;
  });
}
/** Six phrases of 300-400 ms (`onS`: the shortest, s; 100 ms wide) with pauses of 100-350 ms (the reference is kept) or 450-700 ms (`long`: it is gone). `hz(k)`: the pitch of
 *  phrase k; `err(k)`: the pitch of its first `errS` seconds, or 0. */
export function phraseItem(r: () => number, long: boolean, hz: (k: number) => number, err: (k: number) => number, errS: number, onS = 0.3): Ph[] {
  let t = LEAD_S + r() * 0.01;
  return Array.from({ length: 6 }, (_, k) => {
    const on = onS + 0.1 * r();
    const p: Ph = { a: t, b: t + on, hz: hz(k), ...(err(k) ? { err: err(k), errS } : {}) };
    t += on + (long ? 0.45 : 0.1) + 0.25 * r();
    return p;
  });
}
const startOf = (p: Ph): Start => {
  const a = Math.round(p.a * 100);
  return { a, hz: Array<number>(Math.min(START_N, Math.round(p.b * 100) - a)).fill(p.hz) };
};

export interface Item5 extends Omit<Item3, 'kind'> {
  kind: Item3['kind'] | 'err' | 'leap' | 'leapshort' | 'leaperr' | 'under';
  /** Phrase starts to look at (synthetic: the phrases after the first; speech: `phrases`). */
  ph?: Start[];
  /** Speech: offline pYIN with its own onset octave errors moved (`phrases`). */
  refC?: number[];
  spk?: string;
  /** err items: length of the error (ms). */
  errMs?: number;
}

// ---------- scores ----------
/** Sums of one speaker (or of all) in one condition. Absolute errors are kept as a histogram of 1-cent bins (last: 200 and over). */
export interface Sums {
  start: StartSums;
  frames: number;
  sq: number;
  sqPlain: number;
  hist: number[];
  voiced: number;
  missed: number;
  jumps: number;
  offRef: number;
  minutes: number;
}
const zeroSums = (): Sums => ({ start: zero(), frames: 0, sq: 0, sqPlain: 0, hist: Array<number>(201).fill(0), voiced: 0, missed: 0, jumps: 0, offRef: 0, minutes: 0 });
function addInto(a: Sums, b: Sums) {
  for (const k of Object.keys(a.start) as (keyof StartSums)[]) a.start[k] += b.start[k];
  b.hist.forEach((v, i) => (a.hist[i] += v));
  for (const k of ['frames', 'sq', 'sqPlain', 'voiced', 'missed', 'jumps', 'offRef', 'minutes'] as const) a[k] += b[k];
}
export function sumsOf(it: Item5, s: Shown5, delays: number[]): Sums {
  const o = zeroSums();
  starts(it.raw, s, it.ph!, o.start, delays);
  let run = 0; // frames in a row more than 200 cents off (round 2's off-reference episodes: 5 or more)
  const end = () => {
    if (run >= 5) o.offRef++;
    run = 0;
  };
  for (let i = 0; i < Math.min(s.y.length, it.ref.length); i++) {
    if (!(it.ref[i] > 0)) {
      end();
      continue;
    }
    o.voiced++;
    if (!(s.y[i] > 0)) {
      o.missed++;
      end();
      continue;
    }
    const e = Math.abs(1200 * Math.log2(s.y[i] / it.refC![i]));
    if (e > 200) run++;
    else end();
    o.frames++;
    o.sq += e * e;
    o.sqPlain += (1200 * Math.log2(s.y[i] / it.ref[i])) ** 2;
    o.hist[Math.min(200, Math.floor(e))]++;
  }
  end();
  o.jumps = glitchesOnScreen(s, it.refC!) + s.redraws;
  o.minutes = s.y.length / 6000;
  return o;
}
/** Median of the binned absolute errors (cents, linear within a bin). */
const histMedian = (h: number[]) => {
  const half = h.reduce((a, v) => a + v, 0) / 2;
  let c = 0;
  for (let i = 0; i < h.length; i++) {
    if (h[i] && c + h[i] >= half) return i + (half - c) / h[i];
    c += h[i];
  }
  return NaN;
};
/** Figures from pooled sums. */
export const figures = (s: Sums) => ({
  wrong: s.start.wrong / Math.max(1, s.start.n),
  over: s.start.over / Math.max(1, s.start.n),
  lost: s.start.lost / Math.max(1, s.start.n),
  right: s.start.right / Math.max(1, s.start.n),
  badPhrases: s.start.badPhrases / Math.max(1, s.start.phrases),
  delayMs: (10 * s.start.delay) / Math.max(1, s.start.shown),
  rms: Math.sqrt(s.sq / Math.max(1, s.frames)),
  rmsPlain: Math.sqrt(s.sqPlain / Math.max(1, s.frames)),
  medianAbs: histMedian(s.hist),
  within50: s.hist.slice(0, 50).reduce((a, v) => a + v, 0) / Math.max(1, s.frames),
  missed: s.missed / Math.max(1, s.voiced),
  jumps: s.jumps / Math.max(1e-9, s.minutes),
  offRef: s.offRef / Math.max(1e-9, s.minutes),
});
export type Fig = ReturnType<typeof figures>;
const CONDS = ['clean', 'snr30', 'snr20', 'snr10'];

export interface Scores5 {
  /** Rounds 2-4's measures (eval3.ts score3), against plain offline pYIN. */
  r4: Scores3;
  /** Real speech per condition, and `all`: the four pooled. */
  speech: Record<string, Fig & { phrases: number; startFrames: number; frames: number }>;
  delayP95: number;
  /** Onset octave errors, synthetic: pooled (`all`), by length and by pause. */
  err: Record<string, Fig>;
  /** Real octave leaps at a phrase start: share of the start frames drawn right, and ms from the phrase's start until a right reading is on screen. */
  leap: { right: number; wrong: number; lagMedian: number; lagP90: number; n: number };
  /** Real leaps to phrases of only 150-250 ms: share of them with at least 3 frames drawn right. */
  leapShort: { drawn: number; n: number };
  /** The same with an onset error at the pitch of the phrase before (the hardest case). */
  leapErr: { right: number; wrong: number };
}
const q = (v: number[], p: number) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN;
};
export type PerSpeaker = Record<string, Record<string, Sums>>;
export function score5(items: Item5[], spec: Spec): { s: Scores5; per: PerSpeaker } {
  const runner = (r: Raw) => run5(r, settingsOf(spec));
  const r4 = score3(items.filter((it) => !['err', 'leap', 'leapshort', 'leaperr', 'under'].includes(it.kind)) as Item3[], runner);
  const per: PerSpeaker = {};
  const all: Record<string, Sums> = { all: zeroSums() };
  const err: Record<string, Sums> = { all: zeroSums() };
  const leap = zeroSums();
  const leapErr = zeroSums();
  const lags: number[] = [];
  const short = { drawn: 0, n: 0 };
  const delays: number[] = [];
  for (const it of items) {
    if (it.kind === 'speech') {
      const o = sumsOf(it, runner(it.raw), delays);
      per[it.spk!] ??= {};
      per[it.spk!][it.cond!] = o;
      addInto((all[it.cond!] ??= zeroSums()), o);
      addInto(all.all, o);
    } else if (it.kind === 'err') {
      const s = runner(it.raw);
      for (const k of ['all', `${it.errMs} ms`, it.cond!]) starts(it.raw, s, it.ph!, (err[k] ??= zeroSums()).start);
    } else if (it.kind === 'leapshort') {
      const s = runner(it.raw);
      for (const p of it.ph!) {
        short.n++;
        if (starts(it.raw, s, [p]).right >= 3) short.drawn++;
      }
    } else if (it.kind === 'leap' || it.kind === 'leaperr') {
      const s = runner(it.raw);
      starts(it.raw, s, it.ph!, (it.kind === 'leap' ? leap : leapErr).start);
      if (it.kind === 'leap')
        for (const p of it.ph!) {
          let t = Infinity;
          p.hz.forEach((hz, k) => {
            const f = s.frames[p.a + k];
            if (f?.st === 'ok' && near(f.f, hz)) t = Math.min(t, s.at[p.a + k]);
          });
          lags.push(Number.isFinite(t) ? (t - p.a) * 10 : 1000);
        }
    }
  }
  return {
    s: {
      r4,
      speech: Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { ...figures(v), phrases: v.start.phrases, startFrames: v.start.n, frames: v.frames }])),
      delayP95: 10 * q(delays, 0.95),
      err: Object.fromEntries(Object.entries(err).map(([k, v]) => [k, figures(v)])),
      leap: { right: figures(leap).right, wrong: figures(leap).wrong, lagMedian: q(lags, 0.5), lagP90: q(lags, 0.9), n: lags.length },
      leapShort: { drawn: short.drawn / Math.max(1, short.n), n: short.n },
      leapErr: { right: figures(leapErr).right, wrong: figures(leapErr).wrong },
    },
    per,
  };
}

/** Speech already under way when the recording starts: share of the voiced frames of the item drawn right, drawn an octave off, and ms
 *  until something is drawn (the item's length when nothing is). */
export function under(items: Item5[], spec: Spec, cond: string) {
  let voiced = 0;
  let right = 0;
  let wrong = 0;
  let early = 0;
  let earlyRight = 0;
  const first: number[] = [];
  for (const it of items) {
    if (it.kind !== 'under' || it.cond !== cond) continue;
    const s = run5(it.raw, settingsOf(spec));
    let t = s.frames.length;
    s.frames.forEach((f, i) => {
      if (f.st !== 'gap') t = Math.min(t, s.at[i]);
      if (!(it.refC![i] > 0)) return;
      voiced++;
      const ok = f.st === 'ok' && near(f.f, it.refC![i]);
      if (ok) right++;
      if (f.st === 'ok' && octaveOff(f.f, it.refC![i])) wrong++;
      if (i >= 100 && i < 200) {
        early++;
        if (ok) earlyRight++;
      }
    });
    first.push(10 * t);
  }
  return { items: first.length, right: right / Math.max(1, voiced), wrong: wrong / Math.max(1, voiced), rightSecond2: earlyRight / Math.max(1, early), firstMedianMs: q(first, 0.5), firstP90Ms: q(first, 0.9), firstMaxMs: first.length ? Math.max(...first) : NaN };
}

// ---------- the bootstrap over speakers ----------
/** Paired bootstrap (speakers resampled within sex): 95 % percentile intervals of candidate minus baseline and of the baseline's and
 *  candidate's own figures. */
export function bootstrap(base: PerSpeaker, cand: PerSpeaker, sex: Record<string, string>, B = 4000, seed = 20261222) {
  const r = rng(seed);
  const groups = Object.values(Object.groupBy(Object.keys(base), (s) => sex[s] ?? '?')) as string[][];
  const pool = (per: PerSpeaker, ids: string[]) => {
    const o: Record<string, Sums> = { all: zeroSums(), clean: zeroSums() };
    for (const s of ids)
      for (const c of CONDS) {
        if (!per[s][c]) continue;
        addInto(o.all, per[s][c]);
        if (c === 'clean') addInto(o.clean, per[s][c]);
      }
    return { all: figures(o.all), clean: figures(o.clean) };
  };
  const keys: [string, 'all' | 'clean', keyof Fig][] = [
    ['wrong-octave start frames, all conditions', 'all', 'wrong'],
    ['wrong-octave start frames, clean', 'clean', 'wrong'],
    ['rms, clean', 'clean', 'rms'],
    ['rms against plain pYIN, clean', 'clean', 'rmsPlain'],
    ['median abs, clean', 'clean', 'medianAbs'],
    ['within 50 cents, clean', 'clean', 'within50'],
    ['missed voice, clean', 'clean', 'missed'],
    ['jumps a minute, clean', 'clean', 'jumps'],
  ];
  const draws: Record<string, { b: number[]; c: number[]; d: number[] }> = Object.fromEntries(keys.map(([k]) => [k, { b: [], c: [], d: [] }]));
  for (let k = 0; k < B; k++) {
    const ids = groups.flatMap((g) => g.map(() => g[Math.floor(r() * g.length)]));
    const b = pool(base, ids);
    const c = pool(cand, ids);
    for (const [name, cond, f] of keys) {
      draws[name].b.push(b[cond][f]);
      draws[name].c.push(c[cond][f]);
      draws[name].d.push(c[cond][f] - b[cond][f]);
    }
  }
  const ci = (v: number[]) => [q(v, 0.025), q(v, 0.975)];
  const b = pool(base, Object.keys(base));
  const c = pool(cand, Object.keys(base));
  return Object.fromEntries(
    keys.map(([name, cond, f]) => [name, { baseline: b[cond][f], baselineCi: ci(draws[name].b), candidate: c[cond][f], candidateCi: ci(draws[name].c), difference: c[cond][f] - b[cond][f], differenceCi: ci(draws[name].d) }]),
  );
}

// ---------- stage 1 ----------
export function readWav(p: string | URL): Float32Array {
  const b = readFileSync(p);
  let o = 12;
  while (o < b.length) {
    const id = b.toString('ascii', o, o + 4);
    const n = b.readUInt32LE(o + 4);
    if (id === 'fmt ' && b.readUInt32LE(o + 12) !== RATE) throw new Error(`${p}: not ${RATE} Hz`);
    if (id === 'data') {
      const x = new Float32Array(n / 2);
      for (let i = 0; i < n / 2; i++) x[i] = b.readInt16LE(o + 8 + 2 * i) / 32768;
      return x;
    }
    o += 8 + n + (n & 1);
  }
  throw new Error(String(p));
}
export const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / Math.max(1, x.length));
export const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const repo = new URL('../../', import.meta.url);
export type Tracker = { tracked(x: Float32Array, rate?: number): Raw; offline(x: Float32Array): number[] };
export async function tracker(): Promise<Tracker> {
  const dsp = await loadDsp(readFileSync(new URL('app/public/data/dsp.wasm', repo)));
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  return {
    tracked(x, rate = RATE) {
      const raw: Raw = { f: [], vp: [], db: [] };
      const s = new PitchStream((p, r) => dsp.f0TrackVp(p, r), rate, {}, (f, vp, db) => {
        raw.f.push(r3(f));
        raw.vp.push(r3(vp));
        raw.db.push(r3(db));
      });
      for (let i = 0; i < x.length; i += 128) s.push(x.subarray(i, i + 128));
      return raw;
    },
    offline: (x) => Array.from(dsp.f0Track(x, RATE), r3),
  };
}
const SEED = { rehearsal: 12, explore: 13, confirm: 14 } as const; // rounds 1-4: 1-11
type Split = keyof typeof SEED;
function synthetic({ tracked, offline }: Tracker, split: Split): Item5[] {
  const items: Item5[] = [];
  const seed = SEED[split];
  for (const b of { rehearsal: [112, 168, 222, 288], explore: [122, 178, 238, 298], confirm: [108, 152, 198, 252, 322] }[split]) {
    const add = (kind: Item['kind'], c: (t: number) => number, dur: number, size?: number) => {
      const x = voice(c, dur, RATE, seed * 1000 + items.length);
      items.push({ kind, name: `${kind}${b}${size ?? ''}`, base: b, size, raw: tracked(x), ref: offline(x) });
    };
    add('steady', steady(b), 3 + LEAD_S);
    for (const s of [-12, -7, -5, -3, 3, 5, 7, 12]) add('step', step(b, s), 2 + LEAD_S, s);
    for (const s of [-12, 12]) add('glide', glide(b, s), 2 + LEAD_S, s);
  }
  const both = (kind: Item5['kind'], name: string, seq: Ph[], sd: number, more: Partial<Item5> = {}) => {
    const dur = seq[seq.length - 1].b + 0.5;
    const syl: Syl[] = seq.map((p) => ({ a: Math.round(p.a * 100), b: Math.round(p.b * 100), hz: p.hz, ...(p.err ? { err: p.err } : {}) }));
    const ph = seq.slice(1).map(startOf);
    const src: [string, () => Raw][] = [
      ['osc', () => tracked(osc5(contour(seq), dur), OSC_RATE)],
      ['voice', () => tracked(voice(contour(seq), dur, RATE, sd))],
    ];
    for (const [cond, raw] of src) items.push({ kind, name: `${name}-${cond}`, cond, syl, ph, raw: raw(), ref: [], ...more });
  };
  for (const b of { rehearsal: [165, 225, 285], explore: [168, 228, 295], confirm: [158, 208, 262, 325] }[split]) {
    for (let k = 0; k < 3; k++) {
      const sd = seed * 100000 + b * 10 + k;
      both('sylls' as Item['kind'], `sylls${b}-${k}`, syllableItem(b, sd).map(([a, e, hz]) => ({ a, b: e, hz })), sd);
      const errs = [b / 2, b * 2].filter((e) => e >= 75 && e <= 600);
      for (const err of errs) {
        // round 3's and 4's items and measure (50 ms, kept reference); reported
        both('onseterr' as Item['kind'], `e4-${b}-${err}-${k}`, phraseItem(rng(sd + 7), false, () => b, (j) => (j ? err : 0), 0.05), sd + 7);
        for (const ms of [30, 50, 70, 90])
          for (const long of [false, true]) both('err', `err${b}-${err}-${ms}-${long ? 'long' : 'short'}-${k}`, phraseItem(rng(sd + ms), long, () => b, (j) => (j ? err : 0), ms / 1000), sd + ms, { errMs: ms });
      }
      // real octave leaps: every phrase an octave from the one before, the reference still kept
      const lo = b >= 200 ? b / 2 : b;
      const hz = (j: number) => (j % 2 ? 2 * lo : lo);
      both('leap', `leap${b}-${k}`, phraseItem(rng(sd + 11), false, hz, () => 0, 0), sd + 11);
      both('leapshort', `leapshort${b}-${k}`, phraseItem(rng(sd + 13), false, hz, () => 0, 0, 0.15), sd + 13);
      both('leaperr', `leaperr${b}-${k}`, phraseItem(rng(sd + 12), false, hz, (j) => (j ? hz(j - 1) : 0), 0.05), sd + 12);
    }
  }
  return items;
}
/** Up to 8 places per session where a recording starts inside a voice: 100 ms into a phrase of at least 300 ms, 4 s long, 5 s apart. */
export function underWay(ref: number[]): number[] {
  const out: number[] = [];
  for (const p of phrases(ref).starts) {
    const a = p.a + 10;
    if (ref.slice(a, a + 20).every((f) => f > 0) && a + 400 <= ref.length && (!out.length || a - out[out.length - 1] >= 500)) out.push(a);
  }
  return out.slice(0, 8);
}
async function stage1(work: string, split: 'explore' | 'confirm'): Promise<Item5[]> {
  const cache = `${work}/cache5_${split}.json`;
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'));
  const t = await tracker();
  const items = synthetic(t, split);
  const noises = readdirSync(`${work}/noise/${split}`).filter((n) => n.endsWith('.wav')).sort();
  const noiseAudio = new Map(noises.map((n) => [n, readWav(`${work}/noise/${split}/${n}`)]));
  for (const n of noises) {
    const all = noiseAudio.get(n)!;
    const x = all.subarray(0, 60 * RATE); // from its first frame, as a room at the start
    for (const lvl of [-50, -40, -30]) {
      const g = 10 ** (lvl / 20) / rms(x);
      items.push({ kind: 'noise', name: n, cond: String(lvl), raw: t.tracked(x.map((v) => v * g)), ref: [] });
    }
    const a = all.subarray(60 * RATE, 63 * RATE);
    const o = all.subarray(63 * RATE, 73 * RATE);
    for (const lvl of [-40, -30]) {
      const y = new Float32Array(a.length + o.length);
      const ga = 10 ** (-60 / 20) / rms(a);
      const go = 10 ** (lvl / 20) / rms(o);
      a.forEach((v, i) => (y[i] = v * ga));
      o.forEach((v, i) => (y[a.length + i] = v * go));
      items.push({ kind: 'onset', name: n, cond: String(lvl), from: 300, raw: t.tracked(y), ref: [] });
    }
  }
  let k = 0;
  for (const w of readdirSync(`${work}/speech/${split}`).filter((n) => n.endsWith('.wav')).sort()) {
    const x = readWav(`${work}/speech/${split}/${w}`);
    const spk = w.replace('.wav', '');
    const ref = t.offline(x);
    const ph = phrases(ref);
    let e = 0;
    let m = 0;
    ref.forEach((f, i) => {
      if (f > 0)
        for (let j = Math.max(0, (i - 1) * 160); j < Math.min(x.length, (i + 1) * 160); j++) {
          e += x[j] * x[j];
          m++;
        }
    });
    const sLvl = Math.sqrt(e / m);
    const r = rng(hash(`livepitch5:${split}:${w}`));
    const nAll = noiseAudio.get(noises[Math.floor(r() * noises.length)])!;
    const offS = Math.floor(r() * nAll.length);
    const nz = Float32Array.from({ length: x.length }, (_, i) => nAll[(offS + i) % nAll.length]);
    const nr = rms(nz);
    const at = (snr: number) => {
      const g = sLvl / 10 ** (snr / 20) / nr;
      return x.map((v, i) => v + g * nz[i]);
    };
    const speech = { ref, refC: ph.ref, ph: ph.starts, spk };
    items.push({ kind: 'speech', name: w, cond: 'clean', raw: t.tracked(x), ...speech });
    for (const snr of [10, 20, 30]) items.push({ kind: 'speech', name: w, cond: `snr${snr}`, raw: t.tracked(at(snr)), ...speech });
    for (const [cond, y] of [['clean', x], ['snr20', at(20)]] as const)
      for (const a of underWay(ref)) items.push({ kind: 'under', name: w, cond, raw: t.tracked(y.subarray(a * 160, (a + 400) * 160)), ref: ref.slice(a, a + 400), refC: ph.ref.slice(a, a + 400), spk });
    console.error(`tracked session ${++k}`);
  }
  writeFileSync(cache, JSON.stringify(items));
  return items;
}

const pct = (v: number) => (100 * v).toFixed(1);
export function lines(label: string, s: Scores5): string {
  const c = s.speech.clean;
  const a = s.speech.all;
  const sp = c
    ? `\n   real speech, wrong-octave start frames: ${CONDS.map((k) => pct(s.speech[k].wrong)).join('/')} % (clean/30/20/10 dB), pooled ${pct(a.wrong)} % of ${a.startFrames} (overwritten ${pct(a.over)}, right but flagged ${pct(a.lost)}, right ${pct(a.right)}); phrases with >= 3: ${pct(a.badPhrases)} % of ${a.phrases}; start delay ${a.delayMs.toFixed(1)} ms, p95 ${s.delayP95}` +
      `\n   accuracy clean: rms ${c.rms.toFixed(1)} (plain pYIN ${c.rmsPlain.toFixed(1)}), median ${c.medianAbs.toFixed(1)}, within 50 ${pct(c.within50)} % (${c.frames}); missed ${CONDS.map((k) => pct(s.speech[k].missed)).join('/')} %; jumps ${CONDS.map((k) => s.speech[k].jumps.toFixed(2)).join('/')} /min; off-ref ${CONDS.map((k) => s.speech[k].offRef.toFixed(2)).join('/')} /min`
    : '';
  const e = (k: string) => `${pct(s.err[k].wrong)}`;
  return (
    `${label}${sp}\n   onset errors, synthetic: wrong ${e('all')} % (30/50/70/90 ms ${['30 ms', '50 ms', '70 ms', '90 ms'].map(e).join('/')}), overwritten ${pct(s.err.all.over)}, right but flagged ${pct(s.err.all.lost)}, right ${pct(s.err.all.right)} | real leaps at a start: right ${pct(s.leap.right)} %, wrong ${pct(s.leap.wrong)} %, lag ${s.leap.lagMedian}/${s.leap.lagP90} ms | short leaps drawn ${pct(s.leapShort.drawn)} % of ${s.leapShort.n} | leap with an error: right ${pct(s.leapErr.right)}, wrong ${pct(s.leapErr.wrong)} %` +
    `\n   jitter ${s.r4.jitter.toFixed(2)} | lag ${s.r4.stepLag}/${s.r4.glideLag.toFixed(0)} ms, leap ${s.r4.leapLag} | noise drawn ${pct(s.r4.falseVoiced)} % | round 4 onset errors drawn ${pct(s.r4.errorDrawn)} %, false octave flags ${pct(s.r4.onsetFalseOct)} %`
  );
}

// ---------- checks, choice ----------
/** Limits (registered). Each is relative to the baseline unless it is an absolute one. */
export const LIMITS = {
  errRatio: 0.5,
  realRatio: 0.75,
  leapStartMs: 150,
  leapRight: 0.05,
  leapWrong: 0.01,
  leapShort: 0.9,
  leapErrWrong: 0.02,
  addedMs: 10,
  lagMs: 150,
  jitter: 0.2,
  jumps: 0.5,
  offRef: 0.5,
  noise: 0.005,
  missedClean: 0.01,
  missed20: 0.015,
  rms: 3,
  medianAbs: 1,
  within50: 0.005,
};
export type Boot = ReturnType<typeof bootstrap>;
/** `boot`: the bootstrap of candidate against baseline (check T3, confirm only). */
export function checks5(s: Scores5, b: Scores5, boot: Boot | null): Record<string, boolean> {
  const c = s.speech.clean;
  const d = b.speech.clean;
  const L = LIMITS;
  return {
    'T1 synthetic onset errors: wrong-octave start frames <= half of shipped': s.err.all.wrong <= L.errRatio * b.err.all.wrong,
    'T2 real speech, four conditions pooled: wrong-octave start frames <= 0.75 of shipped': s.speech.all.wrong <= L.realRatio * b.speech.all.wrong,
    ...(boot ? { 'T3 the 95 % interval of that difference (bootstrap over speakers) is below 0': boot['wrong-octave start frames, all conditions'].differenceCi[1] < 0 } : {}),
    'T4 real speech pooled: right readings overwritten or flagged at a start not above shipped': s.speech.all.over + s.speech.all.lost <= b.speech.all.over + b.speech.all.lost,
    'L1 octave leap inside a voice, lag <= 150 ms (round 4 check 10)': s.r4.leapLag <= L.lagMs,
    'L2 real leap at a phrase start: on screen within 150 ms (median and 90th percentile)': s.leap.lagMedian <= L.leapStartMs && s.leap.lagP90 <= L.leapStartMs,
    'L3 real leap at a phrase start: start frames drawn right >= shipped - 5 points, wrong <= shipped + 1 point': s.leap.right >= b.leap.right - L.leapRight && s.leap.wrong <= b.leap.wrong + L.leapWrong,
    'L4 real leap to a phrase of 150-250 ms: drawn in >= 90 %': s.leapShort.drawn >= L.leapShort,
    'L5 real leap with an onset error at the old pitch: wrong <= shipped + 2 points': s.leapErr.wrong <= b.leapErr.wrong + L.leapErrWrong,
    '1 added latency on steps and glides <= 10 ms': s.r4.added! <= L.addedMs,
    '2 step and glide lag <= 150 ms': s.r4.lag <= L.lagMs,
    '3 jitter <= shipped + 0.2 cents': s.r4.jitter <= b.r4.jitter + L.jitter,
    '4 on-screen jumps, clean, <= shipped + 0.5 a minute': c.jumps <= d.jumps + L.jumps,
    '5 on-screen jumps, 20 dB, <= shipped + 0.5 a minute': s.speech.snr20.jumps <= b.speech.snr20.jumps + L.jumps,
    '6 off-reference episodes, clean, <= shipped + 0.5 a minute': c.offRef <= d.offRef + L.offRef,
    '7 noise drawn as voice <= shipped + 0.5 points': s.r4.falseVoiced <= b.r4.falseVoiced + L.noise,
    '8 missed voice <= shipped + 1 point clean, + 1.5 at 20 dB': c.missed <= d.missed + L.missedClean && s.speech.snr20.missed <= b.speech.snr20.missed + L.missed20,
    'A1 rms error, clean, <= shipped + 3 cents': c.rms <= d.rms + L.rms,
    'A2 median absolute error, clean, <= shipped + 1 cent': c.medianAbs <= d.medianAbs + L.medianAbs,
    'A3 share within 50 cents, clean, >= shipped - 0.5 points': c.within50 >= d.within50 - L.within50,
  };
}
type Row = { c: Cand; s: Scores5; per: PerSpeaker; ch: Record<string, boolean>; pass: boolean; boot: Boot | null };
/** Explore choice: among candidates passing every check, the lowest share of wrong-octave start frames on real speech (pooled); within
 *  0.2 points of it, the shorter lag of a real leap at a phrase start (90th percentile); then the order of candidates5(). */
export function choose5(rows: Pick<Row, 'c' | 's' | 'pass'>[]) {
  const ok = rows.filter((r) => r.pass);
  if (!ok.length) return null;
  const best = Math.min(...ok.map((r) => r.s.speech.all.wrong));
  const order = candidates5().map((c) => c.label);
  return ok
    .filter((r) => r.s.speech.all.wrong <= best + 0.002)
    .sort((a, b) => a.s.leap.lagP90 - b.s.leap.lagP90 || order.indexOf(a.c.label) - order.indexOf(b.c.label))[0];
}

/** Files frozen5.json records by sha256 (crates/dsp by its git tree, in the workflow). */
export const CODE = [
  'bench/livepitch/eval5.ts',
  'bench/livepitch/eval3.ts',
  'bench/livepitch/eval2.ts',
  'bench/livepitch/current_livepitch.ts',
  'bench/livepitch/fetch5.py',
  'bench/livepitch/synth.ts',
  'bench/livepitch/ts-resolve.mjs',
  'bench/livepitch/speakers5.json',
  '.github/workflows/livepitch5.yml',
  'app/src/lib/livepitch.ts',
  'app/src/lib/livetrace.ts',
  'app/src/lib/dsp.ts',
];
export const codeHashes = () => Object.fromEntries(CODE.map((f) => [f, createHash('sha256').update(readFileSync(new URL(f, repo))).digest('hex')]));

const strip = (s: Scores5) => ({ ...s, r4: { ...s.r4, perStep: undefined, perGlide: undefined } });

async function main(work: string, split: string, priv: string, frozenPath?: string) {
  if (split !== 'explore' && split !== 'confirm') throw new Error('set: explore | confirm');
  const out: Record<string, unknown> = { split, commit: process.env.GITHUB_SHA ?? null, code: codeHashes(), limits: LIMITS };
  let frozen: { candidate: Cand; code: Record<string, string> } | null = null;
  if (split === 'confirm') {
    if (existsSync(new URL('bench/livepitch/results/results5_confirm.json', repo))) throw new Error('confirm already scored: results5_confirm.json is committed');
    frozen = JSON.parse(readFileSync(frozenPath!, 'utf8'));
    const now = codeHashes();
    const diff = CODE.filter((f) => frozen!.code[f] !== now[f]);
    if (diff.length) throw new Error(`code changed since the freeze: ${diff.join(', ')}`);
    if (!frozen!.candidate) throw new Error('no candidate passed explore: no confirm run');
  }
  const sex: Record<string, string> = JSON.parse(readFileSync(new URL('bench/livepitch/speakers5.json', repo), 'utf8')).sex;
  const items = await stage1(work, split);
  const base = score5(items, SHIPPED.spec);
  base.s.r4.added = 0;
  out.appDefaultEqualsBaseline = items.every((it) => JSON.stringify(run5(it.raw, {}).frames) === JSON.stringify(run5(it.raw, settingsOf(SHIPPED.spec)).frames));
  const row = (c: Cand): Row => {
    const { s, per } = score5(items, c.spec);
    s.r4.added = added(s.r4, base.s.r4);
    const boot = bootstrap(base.per, per, sex);
    const ch = checks5(s, base.s, split === 'confirm' ? boot : null);
    return { c, s, per, ch, pass: Object.values(ch).every(Boolean), boot };
  };
  const show = (title: string, rows: Row[]) => {
    console.log(`\n${title}`);
    for (const r of rows) {
      console.log(lines(r.c.label, r.s));
      for (const [k, v] of Object.entries(r.boot!)) {
        const pc = /frames|within|missed/.test(k) ? 100 : 1;
        const f = (x: number) => (pc * x).toFixed(2);
        console.log(`      ${k}: shipped ${f(v.baseline)} [${v.baselineCi.map(f)}], this ${f(v.candidate)} [${v.candidateCi.map(f)}], difference ${f(v.difference)} [${v.differenceCi.map(f)}]`);
      }
      console.log('   fails:', Object.entries(r.ch).filter(([, v]) => !v).map(([k]) => k).join('; ') || 'none');
    }
  };
  const dump = (rows: Row[]) => rows.map((r) => ({ label: r.c.label, spec: r.c.spec, pass: r.pass, checks: r.ch, bootstrap: r.boot, ...strip(r.s) }));
  console.log(lines(`BASELINE: ${SHIPPED.label}`, base.s));
  console.log('app default = baseline:', out.appDefaultEqualsBaseline);
  out.baseline = { label: SHIPPED.label, spec: SHIPPED.spec, ...strip(base.s) };

  // the cap (decides nothing): speech after a pause, noise, and speech already under way
  const noCap = row(NO_CAP);
  const same = (kind: string) => {
    const it = items.filter((x) => x.kind === kind);
    return { items: it.length, identical: it.filter((x) => JSON.stringify(run5(x.raw, settingsOf(SHIPPED.spec)).frames) === JSON.stringify(run5(x.raw, settingsOf(NO_CAP.spec)).frames)).length };
  };
  const cap = {
    afterPause: { withCap: strip(base.s), without: strip(noCap.s), bootstrap: noCap.boot, speech: same('speech'), noise: same('noise') },
    underWay: Object.fromEntries(['clean', 'snr20'].map((k) => [k, { withCap: under(items, SHIPPED.spec, k), without: under(items, NO_CAP.spec, k) }])),
  };
  out.cap = cap;
  show('the cap: the shipped line WITHOUT the cap (bootstrap: without minus with; checks not meant for it)', [noCap]);
  console.log(`   items drawn identically with and without: speech ${cap.afterPause.speech.identical} of ${cap.afterPause.speech.items}, noise ${cap.afterPause.noise.identical} of ${cap.afterPause.noise.items}`);
  for (const [k, v] of Object.entries(cap.underWay)) for (const [n, u] of Object.entries(v)) console.log(`   under way, ${k}, ${n}: ${JSON.stringify(u)}`);

  let rows: Row[];
  let rest: Row[] = [];
  if (split === 'explore') {
    rows = candidates5().map(row);
    show('round 5 explore: the registered candidates', rows);
    const win = choose5(rows);
    out.rows = dump(rows);
    out.chosen = win ? { label: win.c.label, spec: win.c.spec, changes: win.c.changes, gated: win.c.gated } : null;
    console.log('\nchosen for confirm:', win?.c.label ?? 'none passes: no confirm run, nothing shipped');
  } else {
    const c = frozen!.candidate;
    rows = [row(c)];
    rest = candidates5().filter((x) => x.label !== c.label).map(row);
    show('round 5 confirm: the frozen candidate (decides)', rows);
    show('reported only (not deciding)', rest);
    out.rows = dump(rows);
    out.reported = dump(rest);
    out.decision = rows[0].pass ? `ship: ${c.label}` : `do not ship: ${c.label}`;
    console.log('\ndecision:', out.decision);
  }
  writeFileSync(`${work}/results5_${split}.json`, JSON.stringify(out, null, 1));
  mkdirSync(priv, { recursive: true });
  const perUnder = Object.fromEntries(
    [...new Set(items.filter((x) => x.kind === 'under').map((x) => x.spk!))].map((s) => {
      const mine = items.filter((x) => x.spk === s);
      return [s, Object.fromEntries(['clean', 'snr20'].map((k) => [k, { withCap: under(mine, SHIPPED.spec, k), without: under(mine, NO_CAP.spec, k) }]))];
    }),
  );
  writeFileSync(`${priv}/perspeaker5_${split}.json`, JSON.stringify({ split, commit: out.commit, sex, baseline: base.per, noCap: noCap.per, candidates: Object.fromEntries([...rows, ...rest].map((r) => [r.c.label, r.per])), underWay: perUnder }));
}

// ---------- self-test (synthetic only) ----------
async function selftest(full: boolean) {
  const t = (n: string, v: unknown, want: unknown) => {
    if (JSON.stringify(v) !== JSON.stringify(want)) throw new Error(`${n}: ${JSON.stringify(v)}, want ${JSON.stringify(want)}`);
    console.log('ok', n);
  };
  const rep = (f: number, n: number) => Array<number>(n).fill(f);
  const raw = (f: number[]): Raw => ({ f, vp: f.map((x) => (x > 0 ? 0.9 : 0.1)), db: f.map((x) => (x > 0 ? -20 : -60)) });
  const go = (f: number[], spec = SHIPPED.spec) => run5(raw(f), settingsOf(spec));
  // the fault: 5 readings an octave low, then the voice: the wrong seed writes over 3 right readings, then 8 are flagged
  const f = [...rep(0, 20), ...rep(200, 40), ...rep(0, 20), ...rep(100, 5), ...rep(200, 35)];
  const ph: Start[] = [{ a: 80, hz: rep(200, START_N) }];
  const b = starts(raw(f), go(f), ph);
  t('shipped: 8 frames wrong, 3 of them overwritten, 8 right ones flagged', [b.wrong, b.over, b.lost, b.badPhrases], [8, 3, 8, 1]);
  for (const c of candidates5()) {
    const s = starts(raw(f), go(f, c.spec), ph);
    t(`${c.label}: none wrong, none flagged`, [s.wrong, s.over, s.lost, s.right], [0, 0, 0, START_N]);
  }
  t('delay: a run is on screen 7 frames after its start', starts(raw(f), go(f), ph).delay, 7);
  // phrases: a reference with its own onset error is moved, a settled phrase is not; short phrases are left out
  const ref = [...rep(0, 10), ...rep(100, 5), ...rep(200, 30), ...rep(0, 10), ...rep(150, 12), ...rep(0, 10), ...rep(220, 3), ...rep(0, 3), ...rep(220, 30)];
  const p = phrases(ref);
  t('phrases: starts', p.starts.map((x) => x.a), [10, 77]);
  t('phrases: the reference onset error is moved', p.ref.slice(10, 16), rep(200, 6));
  t('phrases: nothing else moves', p.ref.slice(45), ref.slice(45));
  t('phrases: a gap of 3 frames is inside the phrase, and has no true pitch', p.starts[1].hz.slice(0, 8), [...rep(220, 3), 0, 0, 0, 220, 220]);
  // sums: accuracy, histogram and off-reference episodes
  const it: Item5 = { kind: 'speech', name: 'x', cond: 'clean', raw: raw(rep(200, 100)), ref: rep(200, 100), refC: rep(200, 100), ph: [], spk: 'x' };
  const y = rep(200, 100).map((v, i) => (i < 10 ? 0 : i < 20 ? 400 : i < 50 ? v * 2 ** (30 / 1200) : v));
  const o = sumsOf(it, { frames: y.map((v, i) => ({ i, f: v, st: v ? 'ok' : 'gap' })), y, flagged: [], redraws: 0, at: [] }, []);
  t('sums', [o.voiced, o.missed, o.frames, o.offRef, o.hist[200]], [100, 10, 90, 1, 10]);
  t('figures: within 50 cents, median', [figures(o).within50.toFixed(3), figures(o).medianAbs < 1], ['0.889', true]);
  // the bootstrap: no difference gives an interval of 0; a better candidate one below 0
  const one = (wrong: number, n: number): Record<string, Sums> => ({ clean: { ...zeroSums(), start: { ...zero(), wrong, n }, frames: 10, sq: 10, sqPlain: 10, voiced: 10, minutes: 1 } });
  const base = Object.fromEntries(rep(0, 12).map((_, i) => [`s${i}`, one(10 + (i % 4), 100)]));
  const good = Object.fromEntries(rep(0, 12).map((_, i) => [`s${i}`, one(4 + (i % 3), 100)]));
  const k = 'wrong-octave start frames, all conditions';
  t('bootstrap: same', bootstrap(base, base, {}, 200)[k].differenceCi, [0, 0]);
  t('bootstrap: better', bootstrap(base, good, {}, 200)[k].differenceCi[1] < 0, true);
  // the choice rule
  const mk = (j: number, wrong: number, lag: number, pass = true) => ({ c: candidates5()[j], s: { speech: { all: { wrong } }, leap: { lagP90: lag } } as unknown as Scores5, pass });
  t('choice: fewest wrong', choose5([mk(0, 0.03, 100), mk(1, 0.02, 110)])!.c.label, candidates5()[1].label);
  t('choice: within 0.2 points, the shorter leap lag', choose5([mk(2, 0.02, 140), mk(0, 0.0215, 110)])!.c.label, candidates5()[0].label);
  t('choice: a failing candidate is never chosen', choose5([mk(0, 0.03, 100), mk(1, 0.01, 100, false)])!.c.label, candidates5()[0].label);
  t('choice: none', choose5([mk(0, 0.03, 100, false)]), null);
  t('every pipeline names the cap', [SHIPPED, ...candidates5()].map((c) => c.spec.floorWaitS), rep(1, 1 + candidates5().length));
  t('speech under way: starts inside a phrase, 5 s apart', underWay([...rep(0, 10), ...rep(200, 300), ...rep(0, 10), ...rep(200, 300), ...rep(0, 10), ...rep(200, 600)]), [20, 640]);
  if (!full) return;
  // the rehearsal's synthetic items, and the app's synthetic test recording (fixture.wav, a TTS voice) as the only "speech"
  const tr = await tracker();
  const items = synthetic(tr, 'rehearsal');
  const x = readWav(new URL('app/tests/fixtures/fixture.wav', repo));
  const rf = tr.offline(x);
  const pr = phrases(rf);
  const r = rng(12);
  const lvl = rms(x);
  for (const cond of CONDS) {
    const g = cond === 'clean' ? 0 : (lvl / 10 ** (Number(cond.slice(3)) / 20)) * Math.sqrt(3);
    const y = x.map((v) => v + g * (2 * r() - 1));
    items.push({ kind: 'speech', name: 'fixture', cond, raw: tr.tracked(y), ref: rf, refC: pr.ref, ph: pr.starts, spk: 'fixture' });
    if (cond === 'clean') for (const a of underWay(rf)) items.push({ kind: 'under', name: 'fixture', cond, raw: tr.tracked(x.subarray(a * 160, (a + 400) * 160)), ref: rf.slice(a, a + 400), refC: pr.ref.slice(a, a + 400), spk: 'fixture' });
  }
  t('app default = baseline', items.every((q) => JSON.stringify(run5(q.raw, {}).frames) === JSON.stringify(run5(q.raw, settingsOf(SHIPPED.spec)).frames)), true);
  const bs = score5(items, SHIPPED.spec).s;
  bs.r4.added = 0;
  console.log(lines(SHIPPED.label, bs));
  for (const c of [NO_CAP, ...candidates5()]) {
    const { s } = score5(items, c.spec);
    s.r4.added = added(s.r4, bs.r4);
    console.log(lines(c.label, s));
    console.log('   checks failing (synthetic):', Object.entries(checks5(s, bs, null)).filter(([, v]) => !v).map(([n]) => n).join('; ') || 'none');
  }
  for (const c of [SHIPPED, NO_CAP]) console.log('under way (fixture),', c.label, JSON.stringify(under(items, c.spec, 'clean')));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  // The app's code no longer holds the rejected option (results document, section of 2026-12-22): without it every candidate would draw as the baseline.
  if (argv[0] !== '--hashes' && !/seedCheck/.test(readFileSync(new URL('app/src/lib/livepitch.ts', repo), 'utf8')))
    throw new Error('Settings.seedCheck was removed from livepitch.ts after round 5: rerun this study from commit 8e38ce7 (docs/research/live-pitch-round5-results.md)');
  if (argv[0] === '--selftest') await selftest(argv[1] === 'full');
  else if (argv[0] === '--hashes') console.log(JSON.stringify(codeHashes(), null, 1));
  else await main(argv[0], argv[1], argv[2], argv[3]);
}
