// Round 2 of the live pitch smoothing and voicing gate (docs/research/prereg-live-pitch-smoothing-2.md).
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/eval2.ts WORK explore|confirm [frozen2.json]
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/eval2.ts --selftest   (synthetic inputs only: checks the measures)
// WORK holds the audio of fetch2.py (speech/<set>/*.wav, noise/<set>/*.wav). Stage 1 runs the app's streaming tracker once per item
// (raw F0, voicing probability, level per frame; cached in WORK/cache2_<set>.json); stage 2 runs the app's Classifier with each candidate
// on the cached frames. Changes from round 1 (bench/livepitch/eval.ts): the comparator is the shipped pipeline; glitches are counted as
// drawn on screen (PitchTrace.svelte joins counted readings up to 2 frames apart, any flagged frame lifts the pen, and every change to
// a frame already drawn counts); noise items include a sudden onset; the candidates are the 8 of the pre-registration, then the octave
// variants (amendment 1). Glitches are counted on the points the Live screen draws (app/src/lib/livetrace.ts, amendment 1).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadDsp } from '../../app/src/lib/dsp.ts';
import { Classifier, OneEuro, Pass, PitchStream, type Frame, type Settings } from '../../app/src/lib/livepitch.ts';
import { runs, tracePoints } from '../../app/src/lib/livetrace.ts';
import { Classifier as Current } from './current_livepitch.ts';
import { LEAD_S, glide, rng, steady, step, voice } from './synth.ts';

const L = Math.round(LEAD_S * 100); // frames of lead-in before every synthetic voice
const RATE = 16000;

// ---------- audio ----------
function readWav(p: string): Float32Array {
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
  throw new Error(p);
}
const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / Math.max(1, x.length));
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

export interface Raw {
  f: number[];
  vp: number[];
  db: number[];
}
export interface Item {
  kind: 'steady' | 'step' | 'glide' | 'noise' | 'onset' | 'speech';
  name: string;
  cond?: string; // speech: clean | snr10 | snr20 | snr30; noise and onset: level (dBFS)
  base?: number;
  size?: number;
  from?: number; // onset: first frame of the loud part
  raw: Raw;
  ref: number[]; // offline pYIN of the clean audio
}

// ---------- candidates ----------
export type Gate = Pick<Settings, 'theta' | 'marginDb' | 'minRun'>;
/** A candidate as plain JSON (frozen2.json holds one): Settings without the smoother function, plus the One Euro parameters. */
export type Spec = Omit<Settings, 'smoother'> & { oneEuro: { minCutoff: number; beta: number } | null };
export interface Cand {
  label: string;
  spec: Spec;
  /** New features over round 1's candidate, or over the base for the octave variants (for the tie rules). */
  changes: number;
  /** Has a level gate and a smoother (checks 3 and 7 strict), or only octave options on the shipped pipeline (not above). */
  gated: boolean;
}
export const settingsOf = (sp: Spec): Partial<Settings> => {
  const { oneEuro, ...rest } = sp;
  return { ...rest, smoother: oneEuro ? () => new OneEuro(oneEuro.minCutoff, oneEuro.beta) : () => new Pass() };
};
export const SHIPPED: Cand = {
  label: 'SHIPPED (no gate, no smoother)',
  // The round-2 baseline, pinned: the app's SETTINGS now has holdOct 8 and octRefS 0.4 (the round-2 result), and a candidate inherits
  // them through {...SETTINGS, ...s}; without these two fields a rerun would score the new shipping state as the baseline.
  spec: { theta: 0, marginDb: null, minRun: 1, medianN: 1, oneEuro: null, holdOct: 3, octRefS: undefined, octRefN: 1 },
  changes: 0,
  gated: false,
};
export function candidates(): Cand[] {
  const out: Cand[] = [];
  for (const [g, gate] of [
    ['10 dB/80 ms', { theta: 0, marginDb: 10, minRun: 8 }],
    ['6 dB/60 ms', { theta: 0, marginDb: 6, minRun: 6 }],
  ] as const)
    for (const floorS of [3, 1])
      for (const seed of [false, true])
        out.push({
          label: `${g}, floor ${floorS === 3 ? '3 s' : '1 s (runs >= 50 ms)'}, ${seed ? 'seeded' : 'plain'}`,
          // octave handling pinned to round 2's stage A (the app's SETTINGS moved on: holdOct 8, octRefS 0.4; octRefN stays 1, part A did not ship)
          spec: { ...gate, medianN: 3, oneEuro: { minCutoff: 0.5, beta: 0.5 }, floorS, floorRun: floorS === 3 ? 1 : 5, seed, holdOct: 3, octRefS: undefined, octRefN: 1 },
          changes: (gate.marginDb === 10 ? 0 : 1) + (floorS === 3 ? 0 : 1) + (seed ? 1 : 0),
          gated: true,
        });
  return out;
}
/** Stage B (amendment 1): the octave variants of a base (the stage-A pick, or the shipped pipeline when none passes). The first is the
 *  base unchanged. */
export function octaveVariants(base: Cand): Cand[] {
  const out: Cand[] = [];
  for (const keep of [false, true])
    for (const holdOct of [3, 8])
      out.push({
        label: `${base.label}; octave reference ${keep ? 'kept across gaps up to 400 ms' : 'reset with the smoother'}, ${holdOct} frames make a leap`,
        spec: { ...base.spec, ...(keep ? { octRefS: 0.4 } : {}), ...(holdOct !== 3 ? { holdOct } : {}) },
        changes: (keep ? 1 : 0) + (holdOct === 3 ? 0 : 1),
        gated: base.gated,
      });
  return out;
}

// ---------- run ----------
export interface Shown {
  frames: Frame[]; // as the classifier left them (final: nothing already drawn changes)
  y: number[]; // Hz of the counted frames, 0 = not counted
  flagged: boolean[]; // drawn as an unsure dot or an octave mark
  redraws: number; // frames already drawn that changed later
}
export function run(raw: Raw, settings: Partial<Settings>): Shown {
  const cls = new Classifier(settings);
  const seen: Frame[] = [];
  let redraws = 0;
  for (let i = 0; i < raw.f.length; i++) {
    const r = cls.push(raw.f[i], raw.vp[i], raw.db[i]);
    for (let k = r ?? i; k <= i; k++) {
      const now = cls.frames[k];
      const was = seen[k];
      if (was && was.st !== 'gap' && (was.st !== now.st || was.f !== now.f)) redraws++;
      seen[k] = { ...now };
    }
  }
  return shownOf(cls.frames, redraws);
}
const shownOf = (fr: Frame[], redraws: number): Shown => ({
  frames: fr,
  y: fr.map((f) => (f.st === 'ok' ? f.f : 0)),
  flagged: fr.map((f) => f.st === 'unsure' || f.st === 'oct'),
  redraws,
});
/** The earlier classifier: its final trace, and every drawn frame it changed later (each a redraw seen on screen). */
export function runCurrent(raw: Raw): Shown {
  const cls = new Current();
  const seen: { st: string; f: number }[] = [];
  let redraws = 0;
  for (let i = 0; i < raw.f.length; i++) {
    const r = cls.push(raw.f[i]);
    for (let k = r ?? i; k <= i; k++) {
      const now = cls.frames[k];
      const was = seen[k];
      if (was && was.st !== 'gap' && (was.st !== now.st || was.f !== now.f)) redraws++;
      seen[k] = { st: now.st, f: now.f };
    }
  }
  return shownOf(cls.frames as Frame[], redraws);
}

// ---------- measures ----------
const stv = (hz: number) => 12 * Math.log2(hz / 100);
export const med = (v: number[]) => {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const sd = (v: number[]) => {
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1));
};

/**
 * Glitches as drawn on screen (amendment 1): the Live screen draws one point per 100 ms slice (app/src/lib/livetrace.ts tracePoints: the
 * median of the slice's counted readings, else of its flagged ones, drawn dotted) and joins points of one kind up to 300 ms apart
 * (runs). A glitch is a joined pair of points more than 2 st apart while the voiced offline reference, from 130 ms before the first
 * slice to the end of the second, did not move at least half as far. One per pair.
 */
export function glitchesOnScreen(s: Shown, ref: number[]): number {
  let n = 0;
  for (const r of runs(tracePoints(s.frames, 0, Infinity)))
    for (let k = 1; k < r.pts.length; k++) {
      const a = r.pts[k - 1];
      const b = r.pts[k];
      const jump = Math.abs(stv(b.f) - stv(a.f));
      if (jump <= 2) continue;
      const i0 = Math.max(0, Math.round((a.t - 0.05) * 100) - 13);
      const i1 = Math.round((b.t + 0.05) * 100);
      const v = ref.slice(i0, i1).filter((f) => f > 0).map(stv);
      const refMoved = v.length >= 2 ? Math.max(...v) - Math.min(...v) : 0;
      if (refMoved < jump / 2) n++;
    }
  return n;
}
/** SD (cents) of the drawn points from 0.5 to 2.5 s of a steady vowel (reported). */
const pointJitter = (s: Shown) =>
  sd(tracePoints(s.frames, 0, Infinity).filter((p) => !p.u && p.t >= LEAD_S + 0.5 && p.t <= LEAD_S + 2.5).map((p) => 1200 * Math.log2(p.f)));

export interface Scores {
  jitter: number;
  jitterRef: number;
  jitterOnScreen: number;
  leapLag: number; // octave leaps: ms until the counted line is within 1.5 st of the new pitch for 5 frames (1000 = never)
  stepLag: number;
  glideLag: number;
  lag: number;
  added?: number;
  falseVoicedSteady: number;
  falseVoicedOnset: number;
  falseVoiced: number; // mean of the two
  missed: Record<string, number>;
  glitch: Record<string, number>; // on screen, per minute
  offRef: Record<string, number>;
  rmsCents: Record<string, number>;
  flaggedPerMin: Record<string, number>;
  redraws: number; // per minute of clean speech
  perStep: number[];
  perGlide: number[];
}
export function score(items: Item[], runner: (raw: Raw) => Shown): Scores {
  const jit: number[] = [];
  const jitRef: number[] = [];
  const jitScr: number[] = [];
  const leaps: number[] = [];
  const steps: number[] = [];
  const glides: number[] = [];
  const fv = { steady: [0, 0], onset: [0, 0] };
  const miss: Record<string, [number, number]> = {};
  const gl: Record<string, number> = {};
  const mins: Record<string, number> = {};
  const off: Record<string, number> = {};
  const flg: Record<string, number> = {};
  const err: Record<string, [number, number]> = {};
  let redraws = 0;
  for (const it of items) {
    const s = runner(it.raw);
    const y = s.y;
    if (it.kind === 'steady') {
      const v = y.slice(L + 50, L + 251).filter((f) => f > 0).map((f) => 1200 * Math.log2(f));
      jit.push(v.length > 10 ? sd(v) : NaN);
      jitRef.push(sd(it.ref.slice(L + 50, L + 251).filter((f) => f > 0).map((f) => 1200 * Math.log2(f))));
      jitScr.push(pointJitter(s));
    } else if (it.kind === 'step' && Math.abs(it.size!) === 12) {
      const t = stv(it.base!) + it.size!;
      let lag = 1000;
      for (let i = L + 100; i + 5 <= Math.min(y.length, L + 200); i++)
        if (y.slice(i, i + 5).every((f) => f > 0 && Math.abs(stv(f) - t) <= 1.5)) {
          lag = (i - L - 100) * 10;
          break;
        }
      leaps.push(lag);
    } else if (it.kind === 'step') {
      const b = stv(it.base!);
      let lag = 1000;
      for (let i = L + 100; i < Math.min(y.length, L + 200); i++)
        if (y[i] > 0 && (stv(y[i]) - b) / it.size! >= 0.9) {
          lag = (i - L - 100) * 10;
          break;
        }
      steps.push(lag);
    } else if (it.kind === 'glide') {
      const b = stv(it.base!);
      const d: number[] = [];
      for (let i = L + 70; i <= L + 130; i++) {
        if (!(y[i] > 0)) continue;
        const tau = LEAD_S + 0.5 + Math.min(1, Math.max(0, (stv(y[i]) - b) / it.size!));
        d.push((i * 0.01 - tau) * 1000);
      }
      glides.push(d.length ? med(d) : 1000);
    } else if (it.kind === 'noise' || it.kind === 'onset') {
      const part = it.kind === 'onset' ? y.slice(it.from!) : y;
      const a = fv[it.kind === 'onset' ? 'onset' : 'steady'];
      a[0] += part.filter((f) => f > 0).length;
      a[1] += part.length;
    } else {
      const c = it.cond!;
      const ref = it.ref;
      miss[c] ??= [0, 0];
      err[c] ??= [0, 0];
      gl[c] ??= 0;
      off[c] ??= 0;
      flg[c] ??= 0;
      mins[c] ??= 0;
      let runN = 0;
      for (let i = 0; i < Math.min(ref.length, y.length); i++) {
        if (ref[i] > 0) {
          miss[c][1]++;
          if (!(y[i] > 0)) miss[c][0]++;
        }
        if (ref[i] > 0 && y[i] > 0) {
          const e = 1200 * Math.log2(y[i] / ref[i]);
          err[c][0] += e * e;
          err[c][1]++;
          if (Math.abs(e) > 200) runN++;
          else {
            if (runN >= 5) off[c]++;
            runN = 0;
          }
        } else {
          if (runN >= 5) off[c]++;
          runN = 0;
        }
      }
      if (runN >= 5) off[c]++;
      gl[c] += glitchesOnScreen(s, ref) + s.redraws;
      flg[c] += s.flagged.filter(Boolean).length;
      mins[c] += y.length / 6000;
      if (c === 'clean') redraws += s.redraws;
    }
  }
  const stepLag = med(steps);
  const glideLag = med(glides);
  const pm = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / mins[k]]));
  const fs = fv.steady[0] / Math.max(1, fv.steady[1]);
  const fo = fv.onset[0] / Math.max(1, fv.onset[1]);
  return {
    jitter: med(jit),
    jitterRef: med(jitRef),
    jitterOnScreen: med(jitScr),
    leapLag: med(leaps),
    stepLag,
    glideLag,
    lag: Math.max(stepLag, glideLag),
    falseVoicedSteady: fs,
    falseVoicedOnset: fo,
    falseVoiced: (fs + fo) / 2,
    missed: Object.fromEntries(Object.entries(miss).map(([k, [a, b]]) => [k, a / b])),
    glitch: pm(gl),
    offRef: pm(off),
    rmsCents: Object.fromEntries(Object.entries(err).map(([k, [a, b]]) => [k, Math.sqrt(a / b)])),
    flaggedPerMin: pm(flg),
    redraws: redraws / Math.max(1e-9, mins.clean ?? 0),
    perStep: steps,
    perGlide: glides,
  };
}
export const added = (s: Scores, base: Scores) =>
  Math.max(med(s.perStep.map((v, i) => v - base.perStep[i])), med(s.perGlide.map((v, i) => v - base.perGlide[i])));

/** The registered checks against the shipped pipeline (confirm); explore adds missed voice on clean speech. A candidate without a gate
 *  and smoother (octave options on the shipped pipeline) needs jitter and noise false voice not above shipped (amendment 1). */
export function checks(s: Scores, sh: Scores, explore: boolean, gated: boolean): Record<string, boolean> {
  const c: Record<string, boolean> = {
    'added latency <= 80 ms': s.added! <= 80,
    'glide lag <= 150 ms': s.lag <= 150,
    [gated ? 'jitter below shipped' : 'jitter not above shipped']: gated ? s.jitter < sh.jitter : s.jitter <= sh.jitter,
    'on-screen glitches, clean speech, below shipped': s.glitch.clean < sh.glitch.clean,
    [gated ? 'on-screen glitches, 20 dB SNR, below shipped' : 'on-screen glitches, 20 dB SNR, not above shipped']: gated
      ? s.glitch.snr20 < sh.glitch.snr20
      : s.glitch.snr20 <= sh.glitch.snr20,
    'off-reference episodes, clean, <= shipped + 1/min': s.offRef.clean <= sh.offRef.clean + 1,
    [gated ? 'noise false voiced below shipped' : 'noise false voiced not above shipped']: gated
      ? s.falseVoiced < sh.falseVoiced
      : s.falseVoiced <= sh.falseVoiced,
    'missed voiced at 20 dB <= shipped + 5 points': s.missed.snr20 <= sh.missed.snr20 + 0.05,
    'octave leap lag <= 150 ms': s.leapLag <= 150,
  };
  if (explore) c['missed voiced, clean, <= shipped + 3 points'] = s.missed.clean <= sh.missed.clean + 0.03;
  return c;
}
type Row = { c: Cand; s: Scores; ch: Record<string, boolean>; pass: boolean };
/** Stage A: among candidates passing every check, the lowest noise false voiced rate; within 0.5 points the lower clean on-screen
 *  glitch rate, then fewer new features, then the order of candidates(). */
export function chooseA(rows: Row[]) {
  const ok = rows.filter((r) => r.pass);
  ok.sort((a, b) => {
    const d = a.s.falseVoiced - b.s.falseVoiced;
    if (Math.abs(d) > 0.005) return d;
    return a.s.glitch.clean - b.s.glitch.clean || a.c.changes - b.c.changes;
  });
  return ok[0] ?? null;
}
/** Stage B: among variants passing every check, the lowest clean on-screen glitch rate; within 0.1 a minute fewer changes, then order. */
export function chooseB(rows: Row[]) {
  const ok = rows.filter((r) => r.pass);
  ok.sort((a, b) => {
    const d = a.s.glitch.clean - b.s.glitch.clean;
    if (Math.abs(d) > 0.1) return d;
    return a.c.changes - b.c.changes;
  });
  return ok[0] ?? null;
}

/** Files whose sha256 frozen2.json records: the evaluation and the app code it runs (amendment 1). crates/dsp is pinned by its git tree. */
export const CODE = [
  'bench/livepitch/eval2.ts',
  'bench/livepitch/fetch2.py',
  'bench/livepitch/synth.ts',
  'bench/livepitch/ts-resolve.mjs',
  'bench/livepitch/current_livepitch.ts',
  'bench/livepitch/speakers2.json',
  'app/src/lib/livepitch.ts',
  'app/src/lib/livetrace.ts',
  'app/src/lib/dsp.ts',
];
const repo = new URL('../../', import.meta.url);
export const codeHashes = () =>
  Object.fromEntries(CODE.map((f) => [f, createHash('sha256').update(readFileSync(new URL(f, repo))).digest('hex')]));

// ---------- stage 1 ----------
async function stage1(work: string, split: string): Promise<Item[]> {
  const cache = `${work}/cache2_${split}.json`;
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'));
  const dsp = await loadDsp(readFileSync(new URL('../../app/public/data/dsp.wasm', import.meta.url)));
  const tracked = (x: Float32Array): Raw => {
    const raw: Raw = { f: [], vp: [], db: [] };
    const s = new PitchStream((p, r) => dsp.f0TrackVp(p, r), RATE, {}, (f, vp, db) => {
      raw.f.push(f);
      raw.vp.push(vp);
      raw.db.push(db);
    });
    for (let i = 0; i < x.length; i += 128) s.push(x.subarray(i, i + 128));
    const r = (v: number) => Math.round(v * 1000) / 1000;
    return { f: raw.f.map(r), vp: raw.vp.map(r), db: raw.db.map(r) };
  };
  const offline = (x: Float32Array) => Array.from(dsp.f0Track(x, RATE), (v) => Math.round(v * 1000) / 1000);
  const items: Item[] = [];
  // synthetic: new pitches and seeds (round 1: 110-300 Hz seed 1 explore, 95-340 Hz seed 2 confirm)
  const seed = split === 'explore' ? 3 : 4;
  const bases = split === 'explore' ? [105, 150, 210, 280] : [100, 140, 200, 260, 330];
  for (const b of bases) {
    const add = (kind: Item['kind'], c: (t: number) => number, dur: number, size?: number) => {
      const x = voice(c, dur, RATE, seed * 1000 + items.length);
      items.push({ kind, name: `${kind}${b}${size ?? ''}`, base: b, size, raw: tracked(x), ref: offline(x) });
    };
    add('steady', steady(b), 3 + LEAD_S);
    for (const s of [-12, -7, -5, -3, 3, 5, 7, 12]) add('step', step(b, s), 2 + LEAD_S, s); // +-12: octave leaps (amendment 1)
    for (const s of [-12, 12]) add('glide', glide(b, s), 2 + LEAD_S, s);
  }
  const noises = readdirSync(`${work}/noise/${split}`).filter((n) => n.endsWith('.wav')).sort();
  const noiseAudio = new Map(noises.map((n) => [n, readWav(`${work}/noise/${split}/${n}`)]));
  for (const n of noises) {
    const all = noiseAudio.get(n)!;
    // steady: 60 s (file seconds 0-60, recording seconds 120-180) at -50, -40, -30 dBFS
    const x = all.subarray(0, 60 * RATE);
    for (const lvl of [-50, -40, -30]) {
      const g = 10 ** (lvl / 20) / rms(x);
      items.push({ kind: 'noise', name: n, cond: String(lvl), raw: tracked(x.map((v) => v * g)), ref: [] });
    }
    // sudden onset: 3 s of the same noise at -60 dBFS, then 10 s at -40 or -30 dBFS (file seconds 60-73)
    const q = all.subarray(60 * RATE, 63 * RATE);
    const o = all.subarray(63 * RATE, 73 * RATE);
    for (const lvl of [-40, -30]) {
      const y = new Float32Array(q.length + o.length);
      const gq = 10 ** (-60 / 20) / rms(q);
      const go = 10 ** (lvl / 20) / rms(o);
      q.forEach((v, i) => (y[i] = v * gq));
      o.forEach((v, i) => (y[q.length + i] = v * go));
      items.push({ kind: 'onset', name: n, cond: String(lvl), from: 300, raw: tracked(y), ref: [] });
    }
  }
  for (const w of readdirSync(`${work}/speech/${split}`).filter((n) => n.endsWith('.wav')).sort()) {
    const x = readWav(`${work}/speech/${split}/${w}`);
    const ref = offline(x);
    // speech level: RMS over the frames offline pYIN calls voiced
    let e = 0;
    let m = 0;
    ref.forEach((f, i) => {
      if (f > 0)
        for (let k = Math.max(0, (i - 1) * 160); k < Math.min(x.length, (i + 1) * 160); k++) {
          e += x[k] * x[k];
          m++;
        }
    });
    const sLvl = Math.sqrt(e / m);
    const r = rng(hash(`livepitch2:${w}`));
    const nName = noises[Math.floor(r() * noises.length)];
    const nAll = noiseAudio.get(nName)!;
    const offS = Math.floor(r() * (nAll.length - x.length - 1));
    const nz = nAll.subarray(offS, offS + x.length);
    const nr = rms(nz);
    items.push({ kind: 'speech', name: w, cond: 'clean', raw: tracked(x), ref });
    for (const snr of [10, 20, 30]) {
      const g = sLvl / 10 ** (snr / 20) / nr;
      items.push({ kind: 'speech', name: `${w}+${nName}`, cond: `snr${snr}`, raw: tracked(x.map((v, i) => v + g * nz[i])), ref });
    }
    console.error('tracked', w);
  }
  writeFileSync(cache, JSON.stringify(items));
  return items;
}

// ---------- main ----------
const pct = (v: number) => (100 * v).toFixed(1);
const strip = (s: Scores) => ({ ...s, perStep: undefined, perGlide: undefined });
const line = (n: string, s: Scores) =>
  `${n} | jitter ${s.jitter.toFixed(1)} c (ref ${s.jitterRef.toFixed(1)}, on screen ${s.jitterOnScreen.toFixed(1)}) | lag ${s.stepLag}/${s.glideLag.toFixed(0)} ms, leap ${s.leapLag} | added ${s.added!.toFixed(0)} | false voiced ${pct(s.falseVoiced)} % (steady ${pct(s.falseVoicedSteady)}, onset ${pct(s.falseVoicedOnset)}) | missed ${pct(s.missed.clean)}/${pct(s.missed.snr30)}/${pct(s.missed.snr20)}/${pct(s.missed.snr10)} % | on-screen glitch ${s.glitch.clean.toFixed(2)}/${s.glitch.snr20.toFixed(2)} /min | offref ${s.offRef.clean.toFixed(1)} | rms ${s.rmsCents.clean.toFixed(0)} c | flagged ${s.flaggedPerMin.clean.toFixed(1)}/min | redraws ${s.redraws.toFixed(1)}/min`;
const CONFIRM_DONE = new URL('bench/livepitch/results/results2_confirm.json', repo);

async function main(work: string, split: string, frozenPath?: string) {
  const out: Record<string, unknown> = { split, commit: process.env.GITHUB_SHA ?? null, code: codeHashes() };
  let frozen: { stage: string; candidate: Cand; code: Record<string, string> } | null = null;
  if (split === 'confirm') {
    // scored once: refuse if confirm results are committed, or the code differs from what was frozen after explore
    if (existsSync(CONFIRM_DONE)) throw new Error('confirm already scored: bench/livepitch/results/results2_confirm.json exists');
    frozen = JSON.parse(readFileSync(frozenPath!, 'utf8'));
    const now = codeHashes();
    const diff = Object.keys(frozen!.code).filter((f) => frozen!.code[f] !== now[f]);
    if (diff.length) throw new Error(`code changed since the freeze: ${diff.join(', ')}`);
  }
  const items = await stage1(work, split);
  const sh = score(items, (r) => run(r, settingsOf(SHIPPED.spec)));
  sh.added = 0;
  // parity: the app's default classifier is the shipped pipeline
  const def = score(items, (r) => run(r, {}));
  out.appDefaultEqualsShipped = JSON.stringify(strip({ ...def, added: 0 })) === JSON.stringify(strip(sh));
  const cur = score(items, runCurrent);
  cur.added = added(cur, sh);
  const scoreRow = (c: Cand): Row => {
    const s = score(items, (r) => run(r, settingsOf(c.spec)));
    s.added = added(s, sh);
    const ch = checks(s, sh, split === 'explore', c.gated);
    return { c, s, ch, pass: Object.values(ch).every(Boolean) };
  };
  const show = (title: string, rows: Row[]) => {
    console.log(`\n${title}`);
    for (const r of rows) {
      console.log(line(r.c.label, r.s));
      console.log('   fails:', Object.entries(r.ch).filter(([, v]) => !v).map(([k]) => k).join('; ') || 'none');
    }
  };
  const dump = (rows: Row[]) => rows.map((r) => ({ label: r.c.label, spec: r.c.spec, changes: r.c.changes, pass: r.pass, checks: r.ch, ...strip(r.s) }));
  console.log(line(SHIPPED.label, sh));
  console.log(line('CURRENT (earlier classifier; report only)', cur));
  console.log('app default = shipped:', out.appDefaultEqualsShipped);
  out.shipped = strip(sh);
  out.current = strip(cur);
  if (split === 'explore') {
    const a = candidates().map(scoreRow);
    show('stage A: gate, floor and start of a run', a);
    const winA = chooseA(a);
    const base = winA?.c ?? SHIPPED;
    const b = octaveVariants(base).map(scoreRow);
    show(`stage B: octave variants of ${base.label}`, b);
    // the base itself, unchanged, is the first variant; with the shipped pipeline as base it is not a candidate
    const winB = chooseB(base === SHIPPED ? b.slice(1) : b);
    out.stageA = dump(a);
    out.stageAChosen = winA?.c.label ?? null;
    out.stageB = dump(b);
    out.chosen = winB ? { label: winB.c.label, spec: winB.c.spec, gated: winB.c.gated } : null;
    console.log('\nstage A chosen:', out.stageAChosen ?? 'none passes', '\nchosen for confirm:', winB?.c.label ?? 'none passes: no confirm run');
  } else {
    const rows = [scoreRow(frozen!.candidate), scoreRow(candidates()[0])];
    show('confirm: the frozen candidate, then the round-1 reference (report only)', rows);
    out.rows = dump(rows);
    out.decision = rows[0].pass ? `ship: ${rows[0].c.label}` : `do not ship: ${rows[0].c.label}`;
    console.log('\ndecision:', out.decision);
  }
  writeFileSync(`${work}/results2_${split}.json`, JSON.stringify(out, null, 1));
}

// Self-test on synthetic inputs only (no recorded audio): the measures see what they should.
function selftest() {
  const t = (n: string, v: number, want: number) => {
    if (v !== want) throw new Error(`${n}: ${v}, want ${want}`);
    console.log('ok', n, v);
  };
  const shown = (fs: number[]) => run({ f: fs, vp: fs.map(() => 0.9), db: fs.map(() => -20) }, settingsOf(SHIPPED.spec));
  // the baseline is the round-2 one (holdOct 3, no kept reference), not the app's current SETTINGS: a 70 ms octave error is drawn
  // after 3 flagged frames in the baseline, flagged throughout in the frozen candidate (fails if SHIPPED inherits holdOct 8)
  const octErr = [...Array<number>(30).fill(190), ...Array<number>(7).fill(95), ...Array<number>(20).fill(190)];
  const oct = (c: Cand) => run({ f: octErr, vp: octErr.map(() => 0.9), db: octErr.map(() => -20) }, settingsOf(c.spec)).frames.slice(30, 37).filter((f) => f.st === 'oct').length;
  t('baseline: 70 ms octave error flagged for 3 frames, then drawn', oct(SHIPPED), 3);
  t('frozen candidate: 70 ms octave error flagged throughout', oct(octaveVariants(SHIPPED)[3]), 7);
  const steadyRef = (n: number) => Array<number>(n).fill(200);
  const up = (n: number, at: number) => Array.from({ length: n }, (_, i) => (i >= at ? 200 * 2 ** (3 / 12) : 200));
  t('flat line', glitchesOnScreen(shown(steadyRef(100)), steadyRef(100)), 0);
  t('3 st jump the reference does not make: one glitch', glitchesOnScreen(shown(up(100, 50)), steadyRef(100)), 1);
  t('3 st jump the reference also makes', glitchesOnScreen(shown(up(100, 50)), up(100, 50)), 0);
  const gap = (g: number) => up(100, 50).map((v, i) => (i >= 50 - g && i < 50 ? 0 : v));
  t('jump over a 200 ms pause (joined on screen)', glitchesOnScreen(shown(gap(20)), steadyRef(100)), 1);
  t('jump over a 500 ms pause (pen lifted)', glitchesOnScreen(shown([...steadyRef(50), ...Array(50).fill(0), ...up(50, 0)]), steadyRef(150)), 0);
  // a single stray frame inside a 100 ms slice is hidden by the slice median
  t('one stray frame', glitchesOnScreen(shown(steadyRef(100).map((v, i) => (i === 45 ? 300 : v))), steadyRef(100)), 0);
  // redraws: the earlier classifier redraws speech-like syllables; the shipped, candidate and octave classifiers never do
  const syl: Raw = { f: [], vp: [], db: [] };
  for (let k = 0; k < 20; k++) {
    for (let i = 0; i < 25; i++) (syl.f.push(k % 2 ? 150 : 210), syl.vp.push(0.9), syl.db.push(-20));
    for (let i = 0; i < 8; i++) (syl.f.push(0), syl.vp.push(0), syl.db.push(-60));
  }
  t('earlier classifier redraws', runCurrent(syl).redraws > 0 ? 1 : 0, 1);
  for (const c of [SHIPPED, ...candidates(), ...octaveVariants(SHIPPED), ...octaveVariants(candidates()[7])])
    t(`${c.label}: redraws`, run(syl, settingsOf(c.spec)).redraws, 0);
  // the spec survives JSON (frozen2.json)
  const c = octaveVariants(candidates()[5])[3];
  t('spec round trip', JSON.stringify(JSON.parse(JSON.stringify(c.spec))) === JSON.stringify(c.spec) ? 1 : 0, 1);
  t('code hashes', Object.keys(codeHashes()).length, CODE.length);
}

// run only as a script: eval3.ts (docs/research/prereg-live-octave-ref-breath-floor.md) imports the measures from here
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  if (argv[0] === '--selftest') selftest();
  else if (argv[0] === '--hashes') console.log(JSON.stringify(codeHashes(), null, 1));
  else await main(argv[0], argv[1], argv[2]);
}
