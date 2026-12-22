// Parts A (octave reference) and C (a noise gate with missed voice accepted) of docs/research/prereg-live-octave-ref-breath-floor.md.
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/eval3.ts WORK explore|confirm|confirmC [frozen3.json]
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/eval3.ts --selftest   (synthetic only)
// WORK holds the audio of fetch3.py. As round 2 (eval2.ts, whose measures and checks this reuses): stage 1 runs the app's streaming
// tracker once per item (cached in WORK/cache3_<set>.json), stage 2 the app's Classifier with each pipeline. New items: syllable runs
// whose next syllable is 9-10 st away (onset after an offset transient) and phrases that start with a 50 ms octave error.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadDsp } from '../../app/src/lib/dsp.ts';
import { PitchStream, type Settings } from '../../app/src/lib/livepitch.ts';
import { added, candidates, run, score, settingsOf, type Cand, type Item, type Raw, type Scores, type Shown, type Spec } from './eval2.ts';
import { LEAD_S, glide, rng, steady, step, voice } from './synth.ts';

const RATE = 16000;
const OSC_RATE = 48000; // the e2e fake microphone's rate

// ---------- pipelines ----------
/** The shipped pipeline when this study was registered (round 2): no gate, no smoother, holdOct 8, octave reference (the last counted
 *  frame) kept across pauses up to 0.4 s. Pinned, so later changes to the app's SETTINGS do not move the baseline. */
export const CURRENT: Cand = {
  label: 'shipped (round 2: holdOct 8, octave reference = last frame, kept 400 ms)',
  spec: { theta: 0, marginDb: null, minRun: 1, medianN: 1, oneEuro: null, holdOct: 8, octRefS: 0.4, octRefN: 1 },
  changes: 0,
  gated: false,
};
/** Part A candidates: the octave reference is the median of the last N counted frames. */
export const candidatesA = (): Cand[] =>
  [3, 5, 7].map((n) => ({ label: `octave reference = median of the last ${n} counted frames`, spec: { ...CURRENT.spec, octRefN: n }, changes: n, gated: false }));
/** Part C: the gate chosen on round 2's explore data by the owner's rule (see chooseC), on the shipped octave handling (with part A's
 *  reference if A shipped: `octRefN`). */
export const candidateC = (gate: Cand, octRefN: number): Cand => ({
  label: `${gate.label}; holdOct 8, reference kept 400 ms, median of ${octRefN}`,
  spec: { ...gate.spec, holdOct: 8, octRefS: 0.4, octRefN },
  changes: 0,
  gated: true,
});
/** Part C choice (owner rule, on round 2's explore results): among round 2's 8 stage-A candidates passing every round-2 check except
 *  the missed-voice checks (8, 9), the lowest on-screen glitch rate at 20 dB SNR; among those within 0.5 a minute of it, the least
 *  missed voice at 20 dB; then the lower glitch rate, then the order of candidates(). */
export function chooseC(stageA: { label: string; checks: Record<string, boolean>; glitch: Record<string, number>; missed: Record<string, number> }[]) {
  const ok = stageA.filter((r) => Object.entries(r.checks).every(([k, v]) => v || /^missed/.test(k)));
  if (!ok.length) return null;
  const best = Math.min(...ok.map((r) => r.glitch.snr20));
  const tie = ok.filter((r) => r.glitch.snr20 <= best + 0.5);
  tie.sort((a, b) => a.missed.snr20 - b.missed.snr20 || a.glitch.snr20 - b.glitch.snr20);
  return candidates().find((c) => c.label === tie[0].label) ?? null;
}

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
const stv = (hz: number) => 12 * Math.log2(hz / 100);

/** A syllable of a synthetic item: frames [a, b) at `hz`; `err`: its first 50 ms are at this pitch (an octave error). */
export interface Syl {
  a: number;
  b: number;
  hz: number;
  err?: number;
}
export interface Item3 extends Item {
  syl?: Syl[];
}

/** The e2e fake microphone's voice (app/e2e/support/fakeVoice.ts): 8 harmonics at 1/k, gain 0.2, switched on and off at once; the
 *  oscillator runs on through the pauses (its phase is continuous). `seq`: [start s, end s, Hz, error Hz for the first 50 ms or 0]. */
export function osc(seq: [number, number, number, number][], seconds: number, rate = OSC_RATE): Float32Array {
  const x = new Float32Array(Math.round(seconds * rate));
  let ph = 0;
  let k = 0;
  const peak = 1.53; // about the peak of sum sin(k w t) / k, k = 1..8: the Web Audio wave is normalised to 1
  for (let i = 0; i < x.length; i++) {
    const t = i / rate;
    while (k < seq.length - 1 && t >= seq[k][1] && t >= seq[k + 1][0]) k++;
    const [a, b, hz, err] = seq[k];
    const f = err && t >= a && t < a + 0.05 ? err : hz;
    ph += f / rate;
    if (t < a || t >= b) continue;
    let v = 0;
    for (let h = 1; h <= 8; h++) v += Math.sin(2 * Math.PI * h * ph) / h;
    x[i] = (0.2 * v) / peak;
  }
  return x;
}

/** Syllable timing: 12 syllables of 200-300 ms with pauses of 100-350 ms (under the 400 ms reference), after LEAD_S of silence. */
function timing(r: () => number, n: number): [number, number][] {
  let t = LEAD_S + r() * 0.01;
  const out: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const on = 0.2 + 0.1 * r();
    out.push([t, t + on]);
    t += on + 0.1 + 0.25 * r();
  }
  return out;
}
/** Onset after a transient: syllables alternating between `b` and `b` lowered by 9, 9.5 or 10 st (drawn per pair), so every next
 *  syllable is 9-10 st from the last: not octave-like (12 +- 1.5), but octave-like from a last reading 1.5-3 st off. */
export function syllableItem(b: number, seed: number) {
  const r = rng(seed);
  const tm = timing(r, 12);
  const hz: number[] = [];
  for (let k = 0; k < tm.length; k += 2) {
    const d = [9, 9.5, 10][Math.floor(r() * 3)];
    hz.push(b, b * 2 ** (-d / 12));
  }
  return tm.map(([a, e], k) => [a, e, hz[k], 0] as [number, number, number, number]);
}
/** Onset octave errors: 6 phrases of 300-400 ms at `b` with 100-350 ms pauses; every phrase after the first starts with 50 ms at `err`. */
export function errorItem(b: number, err: number, seed: number) {
  const r = rng(seed);
  let t = LEAD_S;
  const out: [number, number, number, number][] = [];
  for (let k = 0; k < 6; k++) {
    const on = 0.3 + 0.1 * r();
    out.push([t, t + on, b, k ? err : 0]);
    t += on + 0.1 + 0.25 * r();
  }
  return out;
}
const sylOf = (seq: [number, number, number, number][]): Syl[] =>
  seq.map(([a, b, hz, err]) => ({ a: Math.round(a * 100), b: Math.round(b * 100), hz, ...(err ? { err } : {}) }));
/** The same sequence from the synthetic voice of round 1 and 2 (synth.ts: formants, jitter, breath noise), at 16 kHz. */
const voiceOf = (seq: [number, number, number, number][], seconds: number, seed: number) =>
  voice(
    (t) => {
      for (const [a, b, hz, err] of seq) if (t >= a && t < b) return err && t < a + 0.05 ? err : hz;
      return 0;
    },
    seconds,
    RATE,
    seed,
  );

// ---------- the new measures ----------
/** Onset after a transient: share of test syllables (every one after the first; none of them octave-like from the syllable before)
 *  with an octave flag in their first 150 ms. Also: share whose previous syllable ended with a counted frame more than 1 st off. */
export function onsetFlags(s: Shown, syl: Syl[]): { n: number; flagged: number; transient: number } {
  let n = 0;
  let flagged = 0;
  let transient = 0;
  for (let k = 1; k < syl.length; k++) {
    const p = syl[k - 1];
    n++;
    if (s.frames.slice(syl[k].a, syl[k].a + 15).some((f) => f.st === 'oct')) flagged++;
    const last = s.frames.slice(p.a, syl[k].a).filter((f) => f.st === 'ok').pop();
    if (last && Math.abs(stv(last.f) - stv(p.hz)) > 1) transient++;
  }
  return { n, flagged, transient };
}
/** Onset octave errors: of the frames of the error (raw reading within 1.5 st of the error pitch, first 100 ms of the phrase), how many
 *  are drawn as counted readings. */
export function errorDrawn(raw: Raw, s: Shown, syl: Syl[]): { n: number; drawn: number } {
  let n = 0;
  let drawn = 0;
  for (const p of syl) {
    if (!p.err) continue;
    for (let i = p.a; i < Math.min(p.a + 10, raw.f.length); i++)
      if (raw.f[i] > 0 && Math.abs(stv(raw.f[i]) - stv(p.err)) <= 1.5) {
        n++;
        if (s.frames[i].st === 'ok') drawn++;
      }
  }
  return { n, drawn };
}
export interface Scores3 extends Scores {
  onsetFalseOct: number;
  onsetFalseOctBy: Record<string, number>;
  transientShare: number;
  onsets: number;
  errorDrawn: number;
  errorFrames: number;
}
export function score3(items: Item3[], runner: (raw: Raw) => Shown): Scores3 {
  const base = score(
    items.filter((it) => it.kind !== ('sylls' as Item['kind']) && it.kind !== ('onseterr' as Item['kind'])),
    runner,
  ) as Scores3;
  const by: Record<string, [number, number]> = {};
  let tr = 0;
  let n = 0;
  let fl = 0;
  let en = 0;
  let ed = 0;
  for (const it of items) {
    if (it.kind === ('sylls' as Item['kind'])) {
      const o = onsetFlags(runner(it.raw), it.syl!);
      const src = it.cond!;
      by[src] ??= [0, 0];
      by[src][0] += o.flagged;
      by[src][1] += o.n;
      n += o.n;
      fl += o.flagged;
      tr += o.transient;
    } else if (it.kind === ('onseterr' as Item['kind'])) {
      const e = errorDrawn(it.raw, runner(it.raw), it.syl!);
      en += e.n;
      ed += e.drawn;
    }
  }
  base.onsetFalseOct = fl / Math.max(1, n);
  base.onsetFalseOctBy = Object.fromEntries(Object.entries(by).map(([k, [a, b]]) => [k, a / b]));
  base.transientShare = tr / Math.max(1, n);
  base.onsets = n;
  base.errorDrawn = ed / Math.max(1, en);
  base.errorFrames = en;
  return base;
}

/** Part A checks (prereg part A): round 2's octave-only checks against the shipped pipeline, check 4 as "not above" like check 5, and
 *  the two new ones. Explore adds check 9. */
export function checksA(s: Scores3, sh: Scores3, explore: boolean): Record<string, boolean> {
  const c: Record<string, boolean> = {
    '1 added latency <= 80 ms': s.added! <= 80,
    '2 step and glide lag <= 150 ms': s.lag <= 150,
    '3 jitter not above shipped': s.jitter <= sh.jitter,
    '4 on-screen glitches, clean, not above shipped': s.glitch.clean <= sh.glitch.clean,
    '5 on-screen glitches, 20 dB, not above shipped': s.glitch.snr20 <= sh.glitch.snr20,
    '6 off-reference episodes, clean, <= shipped + 1/min': s.offRef.clean <= sh.offRef.clean + 1,
    '7 noise false voiced not above shipped': s.falseVoiced <= sh.falseVoiced,
    '8 missed voiced at 20 dB <= shipped + 5 points': s.missed.snr20 <= sh.missed.snr20 + 0.05,
    '10 octave leap lag <= 150 ms': s.leapLag <= 150,
    '11 onset after a transient: false octave flags below shipped': s.onsetFalseOct < sh.onsetFalseOct,
    '12 onset octave errors drawn not above shipped': s.errorDrawn <= sh.errorDrawn,
  };
  if (explore) c['9 missed voiced, clean, <= shipped + 3 points'] = s.missed.clean <= sh.missed.clean + 0.03;
  return c;
}
/** Part C checks (owner decision 2026-12-22): every round-2 check of a gated candidate except missed voice (8, 9: reported only). */
export function checksC(s: Scores3, sh: Scores3): Record<string, boolean> {
  return {
    '1 added latency <= 80 ms': s.added! <= 80,
    '2 step and glide lag <= 150 ms': s.lag <= 150,
    '3 jitter below shipped': s.jitter < sh.jitter,
    '4 on-screen glitches, clean, below shipped': s.glitch.clean < sh.glitch.clean,
    '5 on-screen glitches, 20 dB, below shipped': s.glitch.snr20 < sh.glitch.snr20,
    '6 off-reference episodes, clean, <= shipped + 1/min': s.offRef.clean <= sh.offRef.clean + 1,
    '7 noise false voiced below shipped': s.falseVoiced < sh.falseVoiced,
    '10 octave leap lag <= 150 ms': s.leapLag <= 150,
  };
}
type Row = { c: Cand; s: Scores3; ch: Record<string, boolean>; pass: boolean };
/** Part A choice: among candidates passing every check, the lowest onset false-octave rate; within 1 point, the smaller N. */
export function chooseA(rows: Row[]) {
  const ok = rows.filter((r) => r.pass);
  if (!ok.length) return null;
  const best = Math.min(...ok.map((r) => r.s.onsetFalseOct));
  return ok.filter((r) => r.s.onsetFalseOct <= best + 0.01).sort((a, b) => a.c.spec.octRefN! - b.c.spec.octRefN!)[0];
}

/** Files frozen3.json records by sha256 (crates/dsp by its git tree, in the workflow). */
export const CODE = [
  'bench/livepitch/eval3.ts',
  'bench/livepitch/eval2.ts',
  'bench/livepitch/fetch3.py',
  'bench/livepitch/synth.ts',
  'bench/livepitch/ts-resolve.mjs',
  'bench/livepitch/speakers3.json',
  'bench/livepitch/results/results2_explore.json',
  'app/src/lib/livepitch.ts',
  'app/src/lib/livetrace.ts',
  'app/src/lib/dsp.ts',
];
const repo = new URL('../../', import.meta.url);
export const codeHashes = () =>
  Object.fromEntries(CODE.map((f) => [f, createHash('sha256').update(readFileSync(new URL(f, repo))).digest('hex')]));

// ---------- stage 1 ----------
async function stage1(work: string, split: string): Promise<Item3[]> {
  const cache = `${work}/cache3_${split}.json`;
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'));
  const dsp = await loadDsp(readFileSync(new URL('../../app/public/data/dsp.wasm', import.meta.url)));
  const tracked = (x: Float32Array, rate = RATE): Raw => {
    const raw: Raw = { f: [], vp: [], db: [] };
    const s = new PitchStream((p, r) => dsp.f0TrackVp(p, r), rate, {}, (f, vp, db) => {
      raw.f.push(f);
      raw.vp.push(vp);
      raw.db.push(db);
    });
    for (let i = 0; i < x.length; i += 128) s.push(x.subarray(i, i + 128));
    const r = (v: number) => Math.round(v * 1000) / 1000;
    return { f: raw.f.map(r), vp: raw.vp.map(r), db: raw.db.map(r) };
  };
  const offline = (x: Float32Array) => Array.from(dsp.f0Track(x, RATE), (v) => Math.round(v * 1000) / 1000);
  const items: Item3[] = [];
  // synthetic, new pitches and seeds (round 2: 105-280 seed 3, 100-330 seed 4)
  // rehearsal: the synthetic items of the pre-registration's rehearsal (seen before registration; never scored for a decision)
  const seed = { rehearsal: 5, explore: 8, confirm: 6, confirmC: 7 }[split]!;
  const bases = { rehearsal: [115, 165, 230, 300], explore: [125, 180, 235, 295], confirm: [110, 155, 215, 290, 345], confirmC: [120, 175, 240, 310] }[split]!;
  for (const b of bases) {
    const add = (kind: Item['kind'], c: (t: number) => number, dur: number, size?: number) => {
      const x = voice(c, dur, RATE, seed * 1000 + items.length);
      items.push({ kind, name: `${kind}${b}${size ?? ''}`, base: b, size, raw: tracked(x), ref: offline(x) });
    };
    add('steady', steady(b), 3 + LEAD_S);
    for (const s of [-12, -7, -5, -3, 3, 5, 7, 12]) add('step', step(b, s), 2 + LEAD_S, s);
    for (const s of [-12, 12]) add('glide', glide(b, s), 2 + LEAD_S, s);
  }
  // onset after a transient, and onset octave errors: the e2e fake microphone's voice (48 kHz) and the synthetic voice (16 kHz)
  const sylBases = { rehearsal: [170, 230, 290], explore: [175, 225, 285], confirm: [160, 210, 250, 320], confirmC: [165, 220, 280] }[split]!;
  for (const b of sylBases)
    for (let k = 0; k < 3; k++) {
      const sd = seed * 100000 + b * 10 + k;
      const seq = syllableItem(b, sd);
      const dur = seq[seq.length - 1][1] + 0.5;
      items.push({ kind: 'sylls' as Item['kind'], name: `sylls-osc${b}-${k}`, cond: 'osc', syl: sylOf(seq), raw: tracked(osc(seq, dur), OSC_RATE), ref: [] });
      items.push({ kind: 'sylls' as Item['kind'], name: `sylls-voice${b}-${k}`, cond: 'voice', syl: sylOf(seq), raw: tracked(voiceOf(seq, dur, sd)), ref: [] });
      for (const err of [b / 2, b * 2].filter((e) => e >= 75 && e <= 600)) {
        const q = errorItem(b, err, sd + 7);
        const d2 = q[q.length - 1][1] + 0.5;
        items.push({ kind: 'onseterr' as Item['kind'], name: `err-osc${b}-${err}-${k}`, cond: 'osc', syl: sylOf(q), raw: tracked(osc(q, d2), OSC_RATE), ref: [] });
        items.push({ kind: 'onseterr' as Item['kind'], name: `err-voice${b}-${err}-${k}`, cond: 'voice', syl: sylOf(q), raw: tracked(voiceOf(q, d2, sd + 7)), ref: [] });
      }
    }
  if (work === '-') return items; // self-test: synthetic only
  const noises = readdirSync(`${work}/noise/${split}`).filter((n) => n.endsWith('.wav')).sort();
  const noiseAudio = new Map(noises.map((n) => [n, readWav(`${work}/noise/${split}/${n}`)]));
  for (const n of noises) {
    const all = noiseAudio.get(n)!;
    const x = all.subarray(0, 60 * RATE); // file seconds 0-60 (recording 200-260 s)
    for (const lvl of [-50, -40, -30]) {
      const g = 10 ** (lvl / 20) / rms(x);
      items.push({ kind: 'noise', name: n, cond: String(lvl), raw: tracked(x.map((v) => v * g)), ref: [] });
    }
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
    const r = rng(hash(`liveoctref:${split}:${w}`));
    const nName = noises[Math.floor(r() * noises.length)];
    const nAll = noiseAudio.get(nName)!;
    const offS = Math.floor(r() * nAll.length);
    const nz = Float32Array.from({ length: x.length }, (_, i) => nAll[(offS + i) % nAll.length]); // wraps: the noise files are ~100 s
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
const strip = (s: Scores3) => ({ ...s, perStep: undefined, perGlide: undefined });
const line = (n: string, s: Scores3) =>
  `${n} | jitter ${s.jitter.toFixed(1)} c (on screen ${s.jitterOnScreen.toFixed(1)}) | lag ${s.stepLag}/${s.glideLag.toFixed(0)} ms, leap ${s.leapLag} | added ${s.added!.toFixed(0)} | false voiced ${pct(s.falseVoiced)} % (steady ${pct(s.falseVoicedSteady)}, onset ${pct(s.falseVoicedOnset)}) | missed ${pct(s.missed.clean)}/${pct(s.missed.snr30)}/${pct(s.missed.snr20)}/${pct(s.missed.snr10)} % | on-screen glitch ${s.glitch.clean.toFixed(2)}/${s.glitch.snr20.toFixed(2)} /min | offref ${s.offRef.clean.toFixed(1)} | rms ${s.rmsCents.clean.toFixed(0)} c | onset false octave ${pct(s.onsetFalseOct)} % (${Object.entries(s.onsetFalseOctBy).map(([k, v]) => `${k} ${pct(v)}`).join(', ')}; ${s.onsets} onsets, transient before ${pct(s.transientShare)} %) | onset errors drawn ${pct(s.errorDrawn)} % of ${s.errorFrames}`;

async function main(work: string, split: string, frozenPath?: string) {
  if (!['explore', 'confirm', 'confirmC'].includes(split)) throw new Error('set: explore | confirm | confirmC');
  const out: Record<string, unknown> = { split, commit: process.env.GITHUB_SHA ?? null, code: codeHashes() };
  let frozen: { A: { candidate: Cand | null }; C?: { candidate: Cand; comparator: Cand }; code: Record<string, string> } | null = null;
  if (split !== 'explore') {
    const done = new URL(`bench/livepitch/results/results3_${split}.json`, repo);
    if (existsSync(done)) throw new Error(`${split} already scored: ${done.pathname} exists`);
    frozen = JSON.parse(readFileSync(frozenPath!, 'utf8'));
    const now = codeHashes();
    const diff = Object.keys(frozen!.code).filter((f) => frozen!.code[f] !== now[f]);
    if (diff.length) throw new Error(`code changed since the freeze: ${diff.join(', ')}`);
    if (split === 'confirm' && !frozen!.A.candidate) throw new Error('no part A candidate passed explore: no confirm run');
    if (split === 'confirmC' && !frozen!.C) throw new Error('part C is not frozen');
  }
  const items = await stage1(work, split);
  const comparator = split === 'confirmC' ? frozen!.C!.comparator : CURRENT;
  const sh = score3(items, (r) => run(r, settingsOf(comparator.spec)));
  sh.added = 0;
  const scoreRow = (c: Cand, chk: (s: Scores3) => Record<string, boolean>): Row => {
    const s = score3(items, (r) => run(r, settingsOf(c.spec)));
    s.added = added(s, sh);
    const ch = chk(s);
    return { c, s, ch, pass: Object.values(ch).every(Boolean) };
  };
  const show = (title: string, rows: Row[]) => {
    console.log(`\n${title}`);
    for (const r of rows) {
      console.log(line(r.c.label, r.s));
      console.log('   fails:', Object.entries(r.ch).filter(([, v]) => !v).map(([k]) => k).join('; ') || 'none');
    }
  };
  const dump = (rows: Row[]) => rows.map((r) => ({ label: r.c.label, spec: r.c.spec, pass: r.pass, checks: r.ch, ...strip(r.s) }));
  console.log(line(`COMPARATOR: ${comparator.label}`, sh));
  out.comparator = { label: comparator.label, spec: comparator.spec, ...strip(sh) };
  // parity: the app's default classifier is the comparator (it is the shipped pipeline when scored)
  out.appDefaultEqualsComparator = JSON.stringify(strip({ ...score3(items, (r) => run(r, {})), added: 0 })) === JSON.stringify(strip(sh));
  console.log('app default = comparator:', out.appDefaultEqualsComparator);
  if (split === 'explore') {
    const rows = candidatesA().map((c) => scoreRow(c, (s) => checksA(s, sh, true)));
    show('part A explore: octave reference = median of the last N counted frames', rows);
    const win = chooseA(rows);
    out.rows = dump(rows);
    out.chosen = win ? { label: win.c.label, spec: win.c.spec } : null;
    console.log('\npart A chosen for confirm:', win?.c.label ?? 'none passes: no confirm run');
  } else if (split === 'confirm') {
    const rows = [scoreRow(frozen!.A.candidate!, (s) => checksA(s, sh, false))];
    show('part A confirm: the frozen candidate', rows);
    out.rows = dump(rows);
    out.decision = rows[0].pass ? `ship: ${rows[0].c.label}` : `do not ship: ${rows[0].c.label}`;
    console.log('\ndecision (part A):', out.decision);
  } else {
    const c = frozen!.C!.candidate;
    const rows = [scoreRow(c, (s) => checksC(s, sh))];
    show('part C confirm: the frozen gate (missed voice reported, not a check)', rows);
    const s = rows[0].s;
    const pts = (k: string) => (100 * (s.missed[k] - sh.missed[k])).toFixed(1);
    console.log(`missed voice over shipped: clean +${pts('clean')} points, 30 dB +${pts('snr30')}, 20 dB +${pts('snr20')}, 10 dB +${pts('snr10')}`);
    out.rows = dump(rows);
    out.decision = rows[0].pass ? `ship: ${c.label}` : `do not ship: ${c.label}`;
    console.log('\ndecision (part C):', out.decision);
  }
  writeFileSync(`${work}/results3_${split}.json`, JSON.stringify(out, null, 1));
}

// Self-test on synthetic inputs only: the new measures see what they should, and the candidates behave on frame sequences.
async function selftest(full: boolean) {
  const t = (n: string, v: number, want: number) => {
    if (v !== want) throw new Error(`${n}: ${v}, want ${want}`);
    console.log('ok', n, v);
  };
  const fr = (fs: number[]): Raw => ({ f: fs, vp: fs.map((f) => (f > 0 ? 0.9 : 0.1)), db: fs.map((f) => (f > 0 ? -20 : -60)) });
  // 254 Hz with a transient last frame of 282 Hz, a 12-frame pause, then 150 Hz (the e2e live.spec.ts case)
  const seq = [...Array<number>(25).fill(254), 282, ...Array<number>(12).fill(0), ...Array<number>(25).fill(150)];
  const syl: Syl[] = [
    { a: 0, b: 26, hz: 254 },
    { a: 38, b: 63, hz: 150 },
  ];
  t('shipped: the transient makes the next syllable an octave error', onsetFlags(run(fr(seq), settingsOf(CURRENT.spec)), syl).flagged, 1);
  for (const c of candidatesA()) t(`${c.label}: not flagged`, onsetFlags(run(fr(seq), settingsOf(c.spec)), syl).flagged, 0);
  t('transient seen', onsetFlags(run(fr(seq), settingsOf(CURRENT.spec)), syl).transient, 1);
  // two transient frames: the median of 3 still takes the transient's side only if two of three are off; of 5 it does not
  const seq2 = [...Array<number>(25).fill(254), 282, 283, ...Array<number>(12).fill(0), ...Array<number>(25).fill(150)];
  const syl2: Syl[] = [
    { a: 0, b: 27, hz: 254 },
    { a: 39, b: 64, hz: 150 },
  ];
  t('two transient frames, median of 3: flagged', onsetFlags(run(fr(seq2), settingsOf(candidatesA()[0].spec)), syl2).flagged, 1);
  t('two transient frames, median of 5: not flagged', onsetFlags(run(fr(seq2), settingsOf(candidatesA()[1].spec)), syl2).flagged, 0);
  // an onset octave error after a pause is still flagged by every candidate
  const err = [...Array<number>(30).fill(200), ...Array<number>(15).fill(0), ...Array<number>(5).fill(100), ...Array<number>(25).fill(200)];
  const es: Syl[] = [
    { a: 0, b: 30, hz: 200 },
    { a: 45, b: 75, hz: 200, err: 100 },
  ];
  for (const c of [CURRENT, ...candidatesA()]) t(`${c.label}: onset error drawn`, errorDrawn(fr(err), run(fr(err), settingsOf(c.spec)), es).drawn, 0);
  t('reference without the kept 400 ms: onset error drawn', errorDrawn(fr(err), run(fr(err), settingsOf({ ...CURRENT.spec, octRefS: undefined })), es).drawn, 5);
  // octRefN 1 is the shipped classifier exactly (parity)
  const r1 = run(fr(seq2), settingsOf(CURRENT.spec)).frames.map((f) => f.st + f.f).join();
  t('octRefN 1 = no octRefN', r1 === run(fr(seq2), settingsOf({ ...CURRENT.spec, octRefN: undefined })).frames.map((f) => f.st + f.f).join() ? 1 : 0, 1);
  // the part C choice on round 2's explore results
  const r2 = JSON.parse(readFileSync(new URL('bench/livepitch/results/results2_explore.json', repo), 'utf8'));
  t('part C pick: 10 dB/80 ms, 1 s floor, seeded', chooseC(r2.stageA)?.label === candidates()[3].label ? 1 : 0, 1);
  t('syllable items alternate 9-10 st', syllableItem(200, 1).every(([, , hz], k, a) => !k || Math.abs(Math.abs(stv(hz) - stv(a[k - 1][2])) - 9.5) <= 0.51) ? 1 : 0, 1);
  t('code hashes', Object.keys(codeHashes()).length, CODE.length);
  if (full) {
    // the synthetic items through the real tracker (no recorded audio): counts and rates of the new conditions
    const items = await stage1('-', 'rehearsal');
    for (const c of [CURRENT, ...candidatesA()]) {
      const s = score3(items, (r) => run(r, settingsOf(c.spec)));
      console.log(`${c.label}: onset false octave ${pct(s.onsetFalseOct)} % (${JSON.stringify(s.onsetFalseOctBy)}), transient ${pct(s.transientShare)} % of ${s.onsets}; onset errors drawn ${pct(s.errorDrawn)} % of ${s.errorFrames}; leap ${s.leapLag} lag ${s.lag} jitter ${s.jitter.toFixed(2)}`);
    }
    const c = candidateC(candidates()[3], 1);
    const s = score3(items, (r) => run(r, settingsOf(c.spec)));
    console.log(`part C candidate (synthetic only): leap ${s.leapLag}, lag ${s.stepLag}/${s.glideLag}, jitter ${s.jitter.toFixed(2)}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  if (argv[0] === '--selftest') await selftest(argv[1] === 'full');
  else if (argv[0] === '--hashes') console.log(JSON.stringify(codeHashes(), null, 1));
  else await main(argv[0], argv[1], argv[2]);
}
export type { Settings, Spec };
