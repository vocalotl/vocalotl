// Round 6 of the live pitch line: a voice already sounding at Start (docs/research/prereg-live-pitch-round6.md).
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/eval6.ts WORK explore|confirm PRIVATE [frozen6.json]
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/eval6.ts --selftest       (synthetic only)
// WORK holds the audio of fetch6.py. As rounds 4 and 5 (items and measures reused from eval2.ts, eval3.ts, eval5.ts): stage 1 runs the app's
// streaming tracker once per item (4 processes), stage 2 the app's Classifier with each pipeline. New: how much of the voiced speech of a
// recording that starts inside a voice is drawn, how often noise alone draws something at the start, and synthetic starts (a fricative
// before any pause, held vowels, hum, syllables over hum). PRIVATE (outside the checkout) receives the per-speaker sums; nothing per
// speaker is printed or put in WORK's results6_<set>.json.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Settings } from '../../app/src/lib/livepitch.ts';
import { added, settingsOf, type Cand, type Item, type Raw, type Spec } from './eval2.ts';
import { errorItem, osc, score3, syllableItem, type Item3, type Scores3 } from './eval3.ts';
import { SHIPPED, bootstrap, figures, hash, octaveOff, phrases, readWav, rms, run5, sumsOf, tracker, underWay, type Fig, type PerSpeaker, type Shown5, type Start, type Tracker } from './eval5.ts';
import { LEAD_S, glide, rng, steady, step, voice } from './synth.ts';

const RATE = 16000;
const APP_RATE = 48000;
const SPLITS = ['explore', 'confirm'] as const;
type Split = (typeof SPLITS)[number];
const CONDS = ['clean', 'snr30', 'snr20', 'snr10'];
const CUT_CONDS = ['clean', 'snr20'] as const;
type CutCond = (typeof CUT_CONDS)[number];

// ---------- pipelines ----------
export { SHIPPED };
const cand = (floorWaitS: number, more: object = {}, label = ''): Cand => ({
  label: `wait ${floorWaitS} s${label}`,
  spec: { ...SHIPPED.spec, floorWaitS, ...more } as Spec,
  changes: Object.keys(more).length,
  gated: true,
});
/** The rules tried on explore for a first floor formed by a fricative. None is in the app: they need explore6_rules.patch applied to
 *  livepitch.ts (`git apply bench/livepitch/explore6_rules.patch`), without which `main` leaves them out. */
const RULES: [string, object][] = [
  // A: the first floor after a voice needs 200 or 300 ms without voice instead of 50; B: unless it is 10 dB under that voice
  ['A 200 ms', { firstFloorRun: 20 }],
  ['A 300 ms', { firstFloorRun: 30 }],
  ['B 200 ms', { firstFloorRun: 20, firstFloorDb: 10 }],
  // H: while the floor is the first one, a voiced run of 300 (500) ms passes at 0, 3 or 5 dB over it instead of 10
  ['H 300 ms, 0 dB', { longRun: 30, longDb: 0 }],
  ['H 300 ms, 3 dB', { longRun: 30, longDb: 3 }],
  ['H 300 ms, 5 dB', { longRun: 30, longDb: 5 }],
  ['H 500 ms, 0 dB', { longRun: 50, longDb: 0 }],
];
export const candidates6 = (rules: boolean): Cand[] => [0.3, 0.2].flatMap((w) => [cand(w), ...(rules ? RULES.map(([l, m]) => cand(w, m, `, ${l}`)) : [])]);

// ---------- items ----------
/** A recording that starts inside a voice: `voice[i]` frame i is voiced speech (offline pYIN of the clean audio, at least OVER_DB over that
 *  recording's quiet level: the rest of the "voiced" frames are room tone), `refC` its pitch. */
interface Cut {
  spk: string;
  cond: CutCond;
  raw: Raw;
  refC: number[];
  voice: boolean[];
}
/** Noise alone, START_S long, from the moment the microphone opens. */
interface NoiseStart {
  env: string;
  raw: Raw;
}
interface Synth {
  group: 'fricative' | 'held' | 'hum' | 'syllables over hum';
  name: string;
  raw: Raw;
  /** The intended pitch per frame (0: none). */
  hz: number[];
  /** Frame from which the voice has to be drawn. */
  from: number;
}
interface SpeechItem extends Item3 {
  refC?: number[];
  ph?: Start[];
  spk?: string;
}
interface Items {
  r4: SpeechItem[];
  cuts: Cut[];
  /** The same, but starting 150 ms before a phrase: speech after a pause. */
  after: Cut[];
  starts: NoiseStart[];
  synth: Synth[];
  /** White, pink and brown noise of 9 s, as the room-noise e2e. */
  rooms: { name: string; raw: Raw }[];
}
const none = (): Items => ({ r4: [], cuts: [], after: [], starts: [], synth: [], rooms: [] });
const START_S = 2;
/** Where the noise starts are cut from the recordings (s): confirm between explore's, so that no start is the same. */
const START_FROM = { explore: 0, confirm: 1 } as const;
/** Quiet before the phrase in the cuts that start after a pause (frames). */
const PAUSE_N = 15;
/** A voiced frame this far over the recording's quiet level is speech; one below it is the room (as late_start.ts). */
const OVER_DB = 10;
const SEED = { rehearsal: 15, explore: 16, confirm: 17 } as const; // rounds 1-5: 1-14
const PITCH = { rehearsal: [118, 236], explore: [115, 172, 245, 305], confirm: [111, 158, 205, 262, 315] };

export function coloured(kind: 'white' | 'pink' | 'brown', seconds: number, level: number, seed: number): Float32Array {
  const r = rng(seed);
  for (let i = 0; i < 20; i++) r();
  let brown = 0;
  const p = [0, 0, 0, 0, 0, 0, 0];
  const x = Float32Array.from({ length: Math.round((seconds + 0.5) * APP_RATE) }, () => {
    const w = 2 * r() - 1;
    if (kind === 'white') return w;
    if (kind === 'brown') return (brown = (brown + 0.02 * w) / 1.02);
    p[0] = 0.99886 * p[0] + w * 0.0555179;
    p[1] = 0.99332 * p[1] + w * 0.0750759;
    p[2] = 0.969 * p[2] + w * 0.153852;
    p[3] = 0.8665 * p[3] + w * 0.3104856;
    p[4] = 0.55 * p[4] + w * 0.5329522;
    p[5] = -0.7616 * p[5] - w * 0.016898;
    const v = p.reduce((a, b) => a + b, 0) + w * 0.5362;
    p[6] = w * 0.115926;
    return v;
  }).subarray(APP_RATE / 2); // the filters' own start left out
  const g = level / rms(x);
  return x.map((v) => v * g);
}
const scaled = (x: Float32Array, db: number) => {
  const g = 10 ** (db / 20) / rms(x);
  return x.map((v) => v * g);
};
function synthStarts({ tracked }: Tracker, split: keyof typeof SEED): Synth[] {
  const out: Synth[] = [];
  const seed = SEED[split] * 1000;
  const room = (n: number, sd: number) => scaled(Float32Array.from({ length: n }, ((r) => () => 2 * r() - 1)(rng(sd))), -65);
  // (b) voice, a fricative with no pause before it (3 to 9 dB under the voice, 70 to 180 ms), and the voice held on for 3 s
  let k = 0;
  for (const hz of PITCH[split])
    for (const onS of [0.12, 0.3, 0.6])
      for (const [ms, under] of [
        [70, 6],
        [120, 3],
        [120, 6],
        [120, 9],
        [180, 6],
      ]) {
        const sd = seed + 100 + k++;
        const b = onS + ms / 1000;
        const dur = b + 3;
        const v = scaled(voice(() => hz, dur, RATE, sd), -23);
        const h = scaled(Float32Array.from({ length: Math.round((b - onS) * RATE) }, ((r) => () => 2 * r() - 1)(rng(sd + 7))), -23 - under);
        const x = room(v.length, sd + 9);
        v.forEach((s, i) => {
          const t = i / RATE;
          x[i] += t < onS || t >= b ? s : (h[i - Math.round(onS * RATE)] ?? 0);
        });
        const n = Math.round(dur * 100);
        out.push({ group: 'fricative', name: `${hz} Hz, ${onS} s, ${ms} ms, ${under} dB under`, raw: tracked(x), hz: Array.from({ length: n }, (_, i) => (i / 100 < onS || i / 100 >= b ? hz : 0)), from: Math.round(b * 100) + 5 });
      }
  for (const hz of PITCH[split])
    for (const s of [2, 10]) out.push({ group: 'held', name: `${hz} Hz ${s} s`, raw: tracked(voice(() => hz, s, APP_RATE, seed + hz), APP_RATE), hz: Array<number>(s * 100).fill(hz), from: 0 });
  const humOf = (f: number, db: number, seconds: number, sd: number) => {
    const n = seconds * APP_RATE;
    const h = scaled(Float32Array.from({ length: n }, (_, i) => [1, 2, 3, 4, 5].reduce((a, q) => a + Math.sin((2 * Math.PI * f * q * i) / APP_RATE) / q, 0)), db);
    const w = scaled(Float32Array.from({ length: n }, ((r) => () => 2 * r() - 1)(rng(sd))), db - 20);
    return h.map((v, i) => v + w[i]);
  };
  const SYL = [190, 254, 150, 220, 170, 240, 160, 230];
  const syl = (t: number) => {
    const j = Math.floor((t - 0.5) / 0.37);
    return t >= 0.5 && t - 0.5 - j * 0.37 < 0.25 ? SYL[j % SYL.length] : 0;
  };
  const sp = voice(syl, 10, APP_RATE, seed + 41).map((v, i) => (syl(i / APP_RATE) > 0 ? v : 0));
  for (const f of [100, 120, 180])
    for (const db of [-60, -50, -40]) {
      const h = humOf(f, db, 10, seed + 42);
      out.push({ group: 'hum', name: `${f} Hz ${db} dBFS`, raw: tracked(h, APP_RATE), hz: Array<number>(1000).fill(f), from: 0 });
      out.push({ group: 'syllables over hum', name: `${f} Hz ${db} dBFS`, raw: tracked(sp.map((v, i) => v + h[i]), APP_RATE), hz: Array.from({ length: 1000 }, (_, i) => syl(i / 100)), from: 0 });
    }
  return out;
}
/** Rounds 2-4's synthetic items (steady vowels, steps, glides, leaps, syllables, onset errors) with new pitches and seeds. */
function round4Items({ tracked, offline }: Tracker, split: keyof typeof SEED): SpeechItem[] {
  const items: SpeechItem[] = [];
  const seed = SEED[split];
  for (const b of PITCH[split]) {
    const add = (kind: Item['kind'], c: (t: number) => number, dur: number, size?: number) => {
      const x = voice(c, dur, RATE, seed * 1000 + items.length);
      items.push({ kind, name: `${kind}${b}${size ?? ''}`, base: b, size, raw: tracked(x), ref: offline(x) });
    };
    add('steady', steady(b), 3 + LEAD_S);
    for (const s of [-12, -7, -5, -3, 3, 5, 7, 12]) add('step', step(b, s), 2 + LEAD_S, s);
    for (const s of [-12, 12]) add('glide', glide(b, s), 2 + LEAD_S, s);
    const sylOf = (kind: string, seq: [number, number, number, number][]) =>
      items.push({
        kind: kind as Item['kind'],
        name: `${kind}${b}`,
        cond: 'osc',
        syl: seq.map(([a, e, hz, err]) => ({ a: Math.round(a * 100), b: Math.round(e * 100), hz, ...(err ? { err } : {}) })),
        raw: tracked(osc(seq, seq[seq.length - 1][1] + 0.5), APP_RATE),
        ref: [],
      });
    sylOf('sylls', syllableItem(b, seed * 1000 + b));
    sylOf('onseterr', errorItem(b, b >= 200 ? b / 2 : b * 2, seed * 1000 + b + 1));
  }
  return items;
}
const quantile = (v: number[], p: number) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN;
};
const level = (x: Float32Array, k: number) => 20 * Math.log10(rms(x.subarray(Math.max(0, k * 160 - 200), k * 160 + 200)) + 1e-6);

/** The work of stage 1 in independent pieces. */
function units(t: Tracker, work: string, split: Split): (() => Items)[] {
  const wavs = (d: string) => readdirSync(`${work}/${d}/${split}`).filter((n) => n.endsWith('.wav')).sort();
  const noises = wavs('noise');
  const out: (() => Items)[] = [() => ({ ...none(), r4: round4Items(t, split) }), () => ({ ...none(), synth: synthStarts(t, split) })];
  for (const [j, kind] of (['white', 'pink', 'brown'] as const).entries())
    for (const part of [0, 1])
      out.push(() => {
        const o = none();
        for (let i = 0; i < 100; i++) o.starts.push({ env: kind, raw: t.tracked(coloured(kind, START_S, [0.003, 0.01, 0.03][i % 3], SEED[split] * 1e5 + j * 1e4 + part * 1000 + i), APP_RATE) });
        for (let i = 0; i < 20; i++) o.rooms.push({ name: kind, raw: t.tracked(coloured(kind, 9.1, 0.01, SEED[split] * 1e5 + j * 1e4 + part * 1000 + 500 + i), APP_RATE) });
        return o;
      });
  for (const n of noises)
    out.push(() => {
      const o = none();
      const all = readWav(`${work}/noise/${split}/${n}`);
      const env = n.replace('.wav', '');
      const len = START_S * RATE;
      const from = START_FROM[split] * RATE;
      for (let i = 0; from + (i + 1) * len <= all.length; i++) o.starts.push({ env, raw: t.tracked(scaled(all.subarray(from + i * len, from + (i + 1) * len), [-50, -40, -30][i % 3])) });
      // round 4's noise items (steady: 60 s; a sudden onset after 3 s at -60 dBFS)
      const x = all.subarray(200 * RATE, 260 * RATE);
      for (const lvl of [-50, -40, -30]) o.r4.push({ kind: 'noise', name: n, cond: String(lvl), raw: t.tracked(scaled(x, lvl)), ref: [] });
      for (const lvl of [-40, -30]) {
        const y = new Float32Array(13 * RATE);
        y.set(scaled(all.subarray(260 * RATE, 263 * RATE), -60));
        y.set(scaled(all.subarray(263 * RATE, 273 * RATE), lvl), 3 * RATE);
        o.r4.push({ kind: 'onset', name: n, cond: String(lvl), from: 300, raw: t.tracked(y), ref: [] });
      }
      return o;
    });
  for (const w of wavs('speech'))
    for (const cond of CONDS)
      out.push(() => {
        const o = none();
        const x = readWav(`${work}/speech/${split}/${w}`);
        const spk = w.replace('.wav', '');
        const ref = t.offline(x);
        const ph = phrases(ref);
        const voiced: number[] = [];
        ref.forEach((f, i) => {
          if (f > 0) for (let j = Math.max(0, (i - 1) * 160); j < Math.min(x.length, (i + 1) * 160); j++) voiced.push(x[j]);
        });
        const r = rng(hash(`livepitch6:${split}:${w}`));
        const nAll = readWav(`${work}/noise/${split}/${noises[Math.floor(r() * noises.length)]}`);
        const off = Math.floor(r() * nAll.length);
        const nz = Float32Array.from({ length: x.length }, (_, i) => nAll[(off + i) % nAll.length]);
        const g = cond === 'clean' ? 0 : rms(Float32Array.from(voiced)) / 10 ** (Number(cond.slice(3)) / 20) / rms(nz);
        const y = x.map((v, i) => v + g * nz[i]);
        o.r4.push({ kind: 'speech', name: w, cond, raw: t.tracked(y), ref, refC: ph.ref, ph: ph.starts, spk });
        if (cond !== 'clean' && cond !== 'snr20') return o;
        // the quiet level of the clean recording: the 5th percentile of its frame levels, without the digital silence between utterances
        const quiet = quantile(ref.map((_, k) => level(x, k)).filter((d) => d > -110), 0.05);
        const cut = (a: number): Cut => {
          const refC = ph.ref.slice(a, a + 400);
          const cx = x.subarray(a * 160, (a + 400) * 160);
          return { spk, cond, raw: t.tracked(y.subarray(a * 160, (a + 400) * 160)), refC, voice: refC.map((f, i) => f > 0 && level(cx, i) >= quiet + OVER_DB) };
        };
        const at = underWay(ref);
        o.cuts.push(...at.map(cut));
        o.after.push(...at.map((a) => a - 10 - PAUSE_N).filter((a) => a >= 0 && ref.slice(a, a + PAUSE_N).every((f) => !(f > 0))).map(cut));
        return o;
      });
  return out;
}
const PROCS = 4;
async function stage1(work: string, split: Split): Promise<Items> {
  const part = (k: number) => `${work}/cache6_${split}.${k}.json`;
  const todo = Array.from({ length: PROCS }, (_, k) => k).filter((k) => !existsSync(part(k)));
  await Promise.all(
    todo.map(
      (k) =>
        new Promise<void>((ok, no) => {
          const p = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), '--shard', String(k), work, split], { stdio: 'inherit' });
          p.on('exit', (c) => (c ? no(new Error(`shard ${k}: exit ${c}`)) : ok()));
        }),
    ),
  );
  const parts = Array.from({ length: PROCS }, (_, k) => JSON.parse(readFileSync(part(k), 'utf8')) as Items[]);
  const o = none();
  const n = Math.max(...parts.map((p) => p.length));
  for (let i = 0; i < n; i++) for (const p of parts) if (p[i]) for (const key of Object.keys(o) as (keyof Items)[]) (o[key] as unknown[]).push(...p[i][key]);
  return o;
}
async function shard(k: number, work: string, split: Split) {
  const mine = units(await tracker(), work, split).filter((_, i) => i % PROCS === k);
  writeFileSync(`${work}/cache6_${split}.${k}.json`, JSON.stringify(mine.map((u) => u())));
}

// ---------- measures ----------
/** Frames of one or more cuts. */
export interface CutSums {
  cuts: number;
  voiced: number;
  drawn: number;
  /** drawn solid within 1.5 st of the true pitch; an octave or two off */
  right: number;
  wrong: number;
  /** drawn solid, and those within 50 cents of the true pitch */
  solid: number;
  within50: number;
  /** frames that are not voiced speech, and those of them drawn */
  other: number;
  otherDrawn: number;
  /** cuts with nothing on screen by 1.12 s */
  late: number;
}
const zc = (): CutSums => ({ cuts: 0, voiced: 0, drawn: 0, right: 0, wrong: 0, solid: 0, within50: 0, other: 0, otherDrawn: 0, late: 0 });
const addC = (a: CutSums, b: CutSums) => {
  for (const k of Object.keys(a) as (keyof CutSums)[]) a[k] += b[k];
  return a;
};
const st = (a: number, b: number) => Math.abs(12 * Math.log2(a / b));
export function cutSums(c: Pick<Cut, 'refC' | 'voice'>, s: Shown5): CutSums {
  const o = zc();
  o.cuts = 1;
  if (!s.at.some((t) => t >= 0 && t < 112)) o.late = 1;
  s.frames.forEach((f, i) => {
    if (!c.voice[i]) {
      o.other++;
      if (f.st !== 'gap') o.otherDrawn++;
      return;
    }
    o.voiced++;
    if (f.st !== 'gap') o.drawn++;
    if (f.st === 'ok') o.solid++;
    if (f.st === 'ok' && st(f.f, c.refC[i]) <= 0.5) o.within50++;
    if (f.st === 'ok' && st(f.f, c.refC[i]) <= 1.5) o.right++;
    if (f.st === 'ok' && octaveOff(f.f, c.refC[i])) o.wrong++;
  });
  return o;
}
const cutFig = (s: CutSums) => ({ cuts: s.cuts, voiced: s.voiced, drawn: s.drawn / s.voiced, right: s.right / s.voiced, wrong: s.wrong / s.voiced, within50: s.within50 / Math.max(1, s.solid), otherDrawn: s.otherDrawn / Math.max(1, s.other), late: s.late / s.cuts });
type CutPer = Record<string, Record<CutCond, CutSums>>;

/** Is anything on screen by the end of the first second; frames drawn in the 2 s. */
const early = (s: Shown5) => s.at.some((t) => t >= 0 && t < 100);
export function synthOk(it: Synth, s: Shown5, waitS: number): { ok: boolean; note: string } {
  const near = (i: number) => s.frames[i].st === 'ok' && st(s.frames[i].f, it.hz[i]) <= 1;
  const from = Math.max(it.from, Math.round(waitS * 100) + 10);
  if (it.group === 'syllables over hum') {
    let n = 0;
    let drawn = 0;
    for (let i = 1; i < s.frames.length; i++) {
      if (!(it.hz[i] > 0) || it.hz[i - 1] > 0 || i < from) continue;
      if (i + 25 > s.frames.length) break;
      n++;
      if (Array.from({ length: 25 }, (_, k) => near(i + k)).filter(Boolean).length >= 13) drawn++;
    }
    return { ok: drawn >= 0.9 * n, note: `${drawn}/${n}` };
  }
  const idx = s.frames.map((_, i) => i).filter((i) => i >= from);
  const share = idx.filter(near).length / idx.length;
  return { ok: share >= (it.group === 'fricative' ? 0.9 : 0.95), note: share.toFixed(2) };
}

export interface Scores6 {
  r4: Scores3;
  speech: Record<string, Fig>;
  cuts: Record<CutCond, ReturnType<typeof cutFig>>;
  after: Record<CutCond, ReturnType<typeof cutFig>>;
  /** Share of noise starts with something drawn in the first second (`first`) and in 2 s (`two`), per environment and pooled. */
  starts: Record<string, { n: number; first: number; two: number; frames: number }>;
  synth: Record<string, { ok: number; n: number; failed: string[] }>;
  /** 9 s of white, pink and brown noise: the largest share of frames drawn in one item, and the items with 0.8 % or more. */
  rooms: { n: number; worst: number; over: number };
  /** Items drawn frame for frame as the shipped line (the frames and what each update draws), per condition: whole sessions, which start
   *  with 0.6 s of silence or noise, and (`pause ...`) the cuts that start 150 ms before a phrase. */
  same: Record<string, [number, number]>;
}
/** The DEMAND environment that is a recording of a meeting: people talking, so a line there is not noise drawn. Reported apart. */
const TALK = 'OMEETING';
const NOISES = ['white', 'pink', 'brown'];
export function score6(items: Items, spec: Spec, base: Spec): { s: Scores6; per: PerSpeaker; cutPer: CutPer } {
  const go = (r: Raw) => run5(r, settingsOf(spec));
  const per: PerSpeaker = {};
  const same: Record<string, [number, number]> = {};
  const all: PerSpeaker = { all: {} };
  for (const it of items.r4) {
    if (it.kind !== 'speech') continue;
    const s = go(it.raw);
    (per[it.spk!] ??= {})[it.cond!] = sumsOf(it as Parameters<typeof sumsOf>[0], s, []);
    const e = (same[it.cond!] ??= [0, 0]);
    e[1]++;
    if (JSON.stringify(s) === JSON.stringify(run5(it.raw, settingsOf(base)))) e[0]++;
  }
  for (const p of Object.values(per))
    for (const [c, o] of Object.entries(p)) {
      const a = all.all[c];
      if (!a) all.all[c] = structuredClone(o);
      else {
        for (const k of Object.keys(o) as (keyof typeof o)[]) {
          if (k === 'hist') o.hist.forEach((v, i) => (a.hist[i] += v));
          else if (k === 'start') for (const q of Object.keys(o.start) as (keyof typeof o.start)[]) a.start[q] += o.start[q];
          else a[k] += o[k];
        }
      }
    }
  const cutPer: CutPer = {};
  const cuts = { clean: zc(), snr20: zc() };
  const after = { clean: zc(), snr20: zc() };
  for (const c of items.cuts) {
    const o = cutSums(c, go(c.raw));
    addC((cutPer[c.spk] ??= { clean: zc(), snr20: zc() })[c.cond], o);
    addC(cuts[c.cond], o);
  }
  for (const c of items.after) {
    const e = (same[`pause ${c.cond}`] ??= [0, 0]);
    e[1]++;
    const s = go(c.raw);
    if (JSON.stringify(s) === JSON.stringify(run5(c.raw, settingsOf(base)))) e[0]++;
    addC(after[c.cond], cutSums(c, s));
  }
  const starts: Scores6['starts'] = {};
  for (const n of items.starts) {
    const s = go(n.raw);
    const any = s.frames.filter((f) => f.st !== 'gap').length;
    for (const k of [n.env, ...(NOISES.includes(n.env) ? ['coloured'] : n.env === TALK ? [] : ['DEMAND'])]) {
      const e = (starts[k] ??= { n: 0, first: 0, two: 0, frames: 0 });
      e.n++;
      if (early(s)) e.first++;
      if (any) e.two++;
      e.frames += any;
    }
  }
  const synth: Scores6['synth'] = {};
  for (const it of items.synth) {
    const r = synthOk(it, go(it.raw), spec.floorWaitS!);
    const e = (synth[it.group] ??= { ok: 0, n: 0, failed: [] });
    e.n++;
    if (r.ok) e.ok++;
    else e.failed.push(`${it.name}: ${r.note}`);
  }
  const rooms = { n: 0, worst: 0, over: 0 };
  for (const x of items.rooms) {
    const v = go(x.raw).frames.slice(0, 900).filter((f) => f.st !== 'gap').length / 900;
    rooms.n++;
    rooms.worst = Math.max(rooms.worst, v);
    if (v >= 0.008) rooms.over++;
  }
  return {
    s: {
      r4: score3(items.r4 as Item3[], go),
      speech: Object.fromEntries(Object.entries(all.all).map(([k, v]) => [k, figures(v)])),
      cuts: { clean: cutFig(cuts.clean), snr20: cutFig(cuts.snr20) },
      after: { clean: cutFig(after.clean), snr20: cutFig(after.snr20) },
      starts,
      synth,
      rooms,
      same,
    },
    per,
    cutPer,
  };
}
// ---------- checks ----------
/** Limits (registered). Shares are fractions; "over shipped" is a difference. */
export const LIMITS = {
  drawnMore: 0.03,
  drawnLow: 0.01,
  cutWrong: 0.005,
  cutWithin50: 0.01,
  cutOther: 0.005,
  demandFirst: 0.05,
  colouredFirst: 0.01,
  roomFrames: 0.008,
  sessionsNoisySame: 0.95,
  pauseSame: 0.85,
  pauseShare: 0.005,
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
export type CutBoot = Record<CutCond, { difference: number; ci: [number, number] }>;
/** Speakers resampled within sex: 95 % interval of the difference in the share of voiced speech drawn. */
export function cutBoot(base: CutPer, cand: CutPer, sex: Record<string, string>, B = 4000, seed = 20261222): CutBoot {
  const ids = Object.keys(base);
  const groups = ['F', 'M'].map((g) => ids.filter((s) => sex[s] === g)).filter((g) => g.length);
  const share = (per: CutPer, who: string[], c: CutCond) => {
    const s = who.reduce((a, w) => addC(a, per[w][c]), zc());
    return s.drawn / s.voiced;
  };
  const r = rng(seed);
  const draws = Array.from({ length: B }, () => groups.flatMap((g) => g.map(() => g[Math.floor(r() * g.length)])));
  const one = (c: CutCond) => {
    const d = draws.map((w) => share(cand, w, c) - share(base, w, c));
    return { difference: share(cand, ids, c) - share(base, ids, c), ci: [quantile(d, 0.025), quantile(d, 0.975)] as [number, number] };
  };
  return { clean: one('clean'), snr20: one('snr20') };
}
export function checks6(s: Scores6, b: Scores6, boot: CutBoot): Record<string, boolean> {
  const L = LIMITS;
  const c = s.speech.clean;
  const d = b.speech.clean;
  const both = (f: (k: CutCond) => boolean) => CUT_CONDS.every(f);
  const share = (k: string) => s.same[k][0] / s.same[k][1];
  const first = (k: string) => s.starts[k].first / s.starts[k].n;
  const synth = (g: string) => s.synth[g].ok === s.synth[g].n;
  return {
    'V1 cuts that start in a voice: voiced speech drawn >= shipped + 3 points, clean and at 20 dB': both((k) => boot[k].difference >= L.drawnMore),
    'V2 the 95 % interval of that difference (bootstrap over speakers) lies above 1 point, clean and at 20 dB': both((k) => boot[k].ci[0] > L.drawnLow),
    'V3 those cuts: drawn an octave off <= shipped + 0.5 points; within 50 cents >= shipped - 1 point; frames without voice drawn <= shipped + 0.5 points': both(
      (k) => s.cuts[k].wrong <= b.cuts[k].wrong + L.cutWrong && s.cuts[k].within50 >= b.cuts[k].within50 - L.cutWithin50 && s.cuts[k].otherDrawn <= b.cuts[k].otherDrawn + L.cutOther,
    ),
    'N1 noise alone, DEMAND without the meeting: something drawn in the first second in <= 5 % of starts': first('DEMAND') <= L.demandFirst,
    'N2 white, pink, brown noise alone: in <= 1 % of starts, each': NOISES.every((k) => first(k) <= L.colouredFirst),
    'N3 white, pink, brown noise, 9 s: under 0.8 % of frames drawn in every item': s.rooms.over === 0,
    'P1 whole sessions (0.6 s before the first phrase): drawn as shipped, clean all, 30, 20 and 10 dB >= 95 % of items': share('clean') === 1 && CONDS.slice(1).reduce((a, k) => a + s.same[k][0], 0) >= L.sessionsNoisySame * CONDS.slice(1).reduce((a, k) => a + s.same[k][1], 0),
    'P2 cuts that start 150 ms before a phrase: drawn as shipped in >= 85 % of items; voice drawn >= shipped - 0.5 points; octave off and frames without voice drawn <= shipped + 0.5 points': both(
      (k) => share(`pause ${k}`) >= L.pauseSame && s.after[k].drawn >= b.after[k].drawn - L.pauseShare && s.after[k].wrong <= b.after[k].wrong + L.pauseShare && s.after[k].otherDrawn <= b.after[k].otherDrawn + L.pauseShare,
    ),
    'S1 held vowels, hum and syllables over hum, synthetic: every item drawn': ['held', 'hum', 'syllables over hum'].every(synth),
    'R1 added latency <= 10 ms; step and glide lag and octave leap lag <= 150 ms': s.r4.added! <= L.addedMs && s.r4.lag <= L.lagMs && s.r4.leapLag <= L.lagMs,
    'R2 jitter <= shipped + 0.2 cents': s.r4.jitter <= b.r4.jitter + L.jitter,
    'R3 on-screen jumps <= shipped + 0.5 a minute, clean and at 20 dB; off-reference episodes, clean, <= shipped + 0.5 a minute': c.jumps <= d.jumps + L.jumps && s.speech.snr20.jumps <= b.speech.snr20.jumps + L.jumps && c.offRef <= d.offRef + L.offRef,
    'R4 noise drawn as voice (round 4) <= shipped + 0.5 points': s.r4.falseVoiced <= b.r4.falseVoiced + L.noise,
    'R5 missed voice <= shipped + 1 point clean, + 1.5 at 20 dB': c.missed <= d.missed + L.missedClean && s.speech.snr20.missed <= b.speech.snr20.missed + L.missed20,
    'R6 clean: rms <= shipped + 3 cents, median <= shipped + 1 cent, within 50 cents >= shipped - 0.5 points': c.rms <= d.rms + L.rms && c.medianAbs <= d.medianAbs + L.medianAbs && c.within50 >= d.within50 - L.within50,
  };
}

/** Files frozen6.json records by sha256 (crates/dsp by its git tree, in the workflow). */
export const CODE = [
  'bench/livepitch/eval6.ts',
  'bench/livepitch/eval5.ts',
  'bench/livepitch/eval3.ts',
  'bench/livepitch/eval2.ts',
  'bench/livepitch/current_livepitch.ts',
  'bench/livepitch/fetch6.py',
  'bench/livepitch/fetch5.py',
  'bench/livepitch/synth.ts',
  'bench/livepitch/ts-resolve.mjs',
  'bench/livepitch/speakers5.json',
  '.github/workflows/livepitch6.yml',
  'app/src/lib/livepitch.ts',
  'app/src/lib/livetrace.ts',
  'app/src/lib/dsp.ts',
];
const repo = new URL('../../', import.meta.url);
export const codeHashes = () => Object.fromEntries(CODE.map((f) => [f, createHash('sha256').update(readFileSync(new URL(f, repo))).digest('hex')]));

// ---------- main ----------
const pc = (v: number, d = 1) => (100 * v).toFixed(d);
function lines(label: string, s: Scores6): string {
  const cut = (q: Scores6['cuts']['clean']) => `${q.cuts} cuts, voiced speech drawn ${pc(q.drawn)} % of ${q.voiced} (right ${pc(q.right)}, octave off ${pc(q.wrong, 2)}), within 50 cents ${pc(q.within50)}, without voice drawn ${pc(q.otherDrawn, 2)} %, nothing by 1.12 s ${pc(q.late)} %`;
  const n = (k: string) => `${k} ${pc(s.starts[k].first / s.starts[k].n, 2)} % of ${s.starts[k].n} (in 2 s ${pc(s.starts[k].two / s.starts[k].n, 2)} %, ${pc(s.starts[k].frames / s.starts[k].n / (100 * START_S), 2)} % of frames)`;
  const each = Object.entries(s.starts).filter(([k]) => ![...NOISES, 'coloured', 'DEMAND', TALK].includes(k)).map(([k, v]) => `${k} ${v.first}`).join(', ');
  return (
    `${label}\n   start in a voice: clean ${cut(s.cuts.clean)}\n                     20 dB ${cut(s.cuts.snr20)}\n   start 150 ms before a phrase: clean ${cut(s.after.clean)}\n                     20 dB ${cut(s.after.snr20)}` +
    `\n   noise starts, something drawn in the first second: ${['DEMAND', TALK, ...NOISES].map(n).join('; ')}\n     starts by environment: ${each}\n   9 s of white, pink, brown noise: most drawn in one item ${pc(s.rooms.worst, 2)} %, ${s.rooms.over} of ${s.rooms.n} at 0.8 % or more` +
    `\n   synthetic: ${Object.entries(s.synth).map(([k, v]) => `${k} ${v.ok}/${v.n}`).join(', ')}\n   drawn as shipped: ${Object.entries(s.same).map(([k, [a, b]]) => `${k} ${a}/${b}`).join(', ')}` +
    `\n   round 4: jitter ${s.r4.jitter.toFixed(2)}, lag ${s.r4.stepLag}/${s.r4.glideLag.toFixed(0)} ms, leap ${s.r4.leapLag}, added ${s.r4.added!.toFixed(0)}, noise drawn ${pc(s.r4.falseVoiced, 2)} %, jumps ${s.speech.clean.jumps.toFixed(2)}/${s.speech.snr20.jumps.toFixed(2)}, off-ref ${s.speech.clean.offRef.toFixed(2)}, missed ${CONDS.map((k) => pc(s.speech[k].missed)).join('/')} %, rms ${s.speech.clean.rms.toFixed(1)}, median ${s.speech.clean.medianAbs.toFixed(2)}, within 50 ${pc(s.speech.clean.within50)} %`
  );
}
const strip = (s: Scores6) => ({ ...s, r4: { ...s.r4, perStep: undefined, perGlide: undefined } });
interface Row {
  c: Cand;
  s: Scores6;
  per: PerSpeaker;
  cutPer: CutPer;
  boot: CutBoot;
  ch: Record<string, boolean>;
  pass: boolean;
}
/** Among candidates passing every check, the one that draws the most voiced speech in the clean cuts. */
export function choose6(rows: Pick<Row, 'c' | 's' | 'pass'>[]) {
  return rows.filter((r) => r.pass).sort((a, b) => b.s.cuts.clean.drawn - a.s.cuts.clean.drawn)[0] ?? null;
}
async function main(work: string, split: string, priv: string, frozenPath?: string) {
  if (split !== 'explore' && split !== 'confirm') throw new Error('set: explore | confirm');
  let frozen: { candidate: Cand; code: Record<string, string> } | null = null;
  if (split === 'confirm') {
    if (existsSync(new URL('bench/livepitch/results/results6_confirm.json', repo))) throw new Error('confirm already scored: results6_confirm.json is committed');
    frozen = JSON.parse(readFileSync(frozenPath!, 'utf8'));
    const now = codeHashes();
    const diff = CODE.filter((f) => frozen!.code[f] !== now[f]);
    if (diff.length) throw new Error(`code changed since the freeze: ${diff.join(', ')}`);
  }
  const lst = JSON.parse(readFileSync(new URL('bench/livepitch/speakers5.json', repo), 'utf8'));
  const want = [...lst[split].F, ...lst[split].M].sort();
  const have = readdirSync(`${work}/speech/${split}`).filter((n) => n.endsWith('.wav')).map((n) => n.replace('.wav', '')).sort();
  if (JSON.stringify(want) !== JSON.stringify(have)) throw new Error(`speakers: ${have.length} files do not match the ${want.length} listed`);
  const items = await stage1(work, split);
  const base = score6(items, SHIPPED.spec, SHIPPED.spec);
  base.s.r4.added = 0;
  const appDefault = [...items.r4, ...items.cuts, ...items.starts].every((it) => JSON.stringify(run5(it.raw, {})) === JSON.stringify(run5(it.raw, settingsOf(SHIPPED.spec))));
  const row = (c: Cand): Row => {
    const { s, per, cutPer } = score6(items, c.spec, SHIPPED.spec);
    s.r4.added = added(s.r4, base.s.r4);
    const boot = cutBoot(base.cutPer, cutPer, lst.sex);
    const ch = checks6(s, base.s, boot);
    return { c, s, per, cutPer, boot, ch, pass: Object.values(ch).every(Boolean) };
  };
  const show = (r: Row) => {
    console.log(`\n${lines(r.c.label, r.s)}`);
    for (const k of CUT_CONDS) console.log(`   voiced speech drawn, ${k}: difference ${pc(r.boot[k].difference, 2)} points [${r.boot[k].ci.map((v) => pc(v, 2)).join(', ')}]`);
    console.log('   fails:', Object.entries(r.ch).filter(([, v]) => !v).map(([k]) => k).join('; ') || 'none');
  };
  console.log(lines(`BASELINE: ${SHIPPED.label}`, base.s));
  console.log('app default = baseline:', appDefault);
  const out: Record<string, unknown> = { split, commit: process.env.GITHUB_SHA ?? null, code: codeHashes(), limits: LIMITS, appDefaultEqualsBaseline: appDefault, baseline: strip(base.s) };
  const dump = (r: Row) => ({ label: r.c.label, spec: r.c.spec, pass: r.pass, checks: r.ch, bootstrap: r.boot, bootstrapSessions: bootstrap(base.per, r.per, lst.sex), ...strip(r.s) });
  let rows: Row[];
  if (split === 'explore') {
    const patched = readFileSync(new URL('app/src/lib/livepitch.ts', repo), 'utf8').includes('firstFloorRun');
    if (!patched) console.log('(the rules for a first floor formed by a fricative are left out: explore6_rules.patch is not applied)');
    rows = candidates6(patched).map(row);
    rows.forEach(show);
    const win = choose6(rows);
    out.rows = rows.map(dump);
    out.chosen = win?.c ?? null;
    console.log('\npasses every check and draws the most voice:', win?.c.label ?? 'none');
  } else {
    const c = frozen!.candidate;
    rows = [c, ...candidates6(false).filter((x) => x.label !== c.label)].map(row);
    console.log('\nTHE FROZEN CANDIDATE (decides); after it, reported only');
    rows.forEach(show);
    out.rows = rows.map(dump);
    out.decision = rows[0].pass ? `ship: ${c.label}` : `do not ship: ${c.label}`;
    console.log('\ndecision:', out.decision);
  }
  writeFileSync(`${work}/results6_${split}.json`, JSON.stringify(out, null, 1));
  mkdirSync(priv, { recursive: true });
  writeFileSync(
    `${priv}/perspeaker6_${split}.json`,
    JSON.stringify({ split, commit: out.commit, sex: lst.sex, baseline: { sessions: base.per, cuts: base.cutPer }, candidates: Object.fromEntries(rows.map((r) => [r.c.label, { sessions: r.per, cuts: r.cutPer }])) }),
  );
}

// ---------- self-test (synthetic only) ----------
async function selftest() {
  const t = (n: string, v: unknown, want: unknown) => {
    if (JSON.stringify(v) !== JSON.stringify(want)) throw new Error(`${n}: ${JSON.stringify(v)}, want ${JSON.stringify(want)}`);
    console.log('ok', n);
  };
  const rep = <T>(v: T, n: number) => Array<T>(n).fill(v);
  const raw = (f: number[], db = f.map((x) => (x > 0 ? -20 : -60))): Raw => ({ f, vp: f.map((x) => (x > 0 ? 0.9 : 0.1)), db });
  const [w3, w2] = candidates6(false);
  t('candidates without the patch', candidates6(false).map((c) => c.spec.floorWaitS), [0.3, 0.2]);
  // a voice that sounds on: drawn from 1 s, 0.3 s, 0.2 s
  const held = raw(rep(200, 200));
  const first = (c: Cand) => run5(held, settingsOf(c.spec)).frames.findIndex((f) => f.st !== 'gap');
  t('a held voice is drawn from', [SHIPPED, w3, w2].map(first), [100, 30, 20]);
  // cut sums: 200 frames; 10 room frames, 20 frames without voice, drawn an octave off for 5
  const y = rep(200, 200).map((v, i) => (i < 30 ? 0 : i < 35 ? 400 : v));
  const s: Shown5 = { frames: y.map((f, i) => ({ i, f, st: f ? 'ok' : 'gap' })), y, flagged: [], redraws: 0, at: y.map((f, i) => (f ? Math.max(37, i) : -1)) };
  const refC = rep(200, 200).map((v, i) => (i >= 180 ? 0 : v));
  t('cut sums', cutSums({ refC, voice: refC.map((f, i) => f > 0 && i >= 10) }, s), { cuts: 1, voiced: 170, drawn: 150, right: 145, wrong: 5, solid: 150, within50: 145, other: 30, otherDrawn: 20, late: 0 });
  t('a cut with nothing on screen by 1.12 s is late', cutSums({ refC, voice: rep(true, 200) }, { ...s, at: s.at.map((a) => (a < 0 ? a : a + 80)) }).late, 1);
  // the bootstrap and the checks
  const per = (drawn: (i: number) => number): CutPer => Object.fromEntries(rep(0, 20).map((_, i) => [`s${i}`, { clean: { ...zc(), voiced: 100, drawn: drawn(i) }, snr20: { ...zc(), voiced: 100, drawn: drawn(i) } }]));
  const sex = Object.fromEntries(rep(0, 20).map((_, i) => [`s${i}`, i % 2 ? 'M' : 'F']));
  t('bootstrap: no difference', cutBoot(per((i) => 70 + (i % 5)), per((i) => 70 + (i % 5)), sex, 300).clean, { difference: 0, ci: [0, 0] });
  const up = cutBoot(per(() => 70), per((i) => 73 + (i % 5)), sex, 300).clean;
  t('bootstrap: 5 points more', [up.difference.toFixed(3), up.ci[0] > 0.04 && up.ci[1] < 0.06], ['0.050', true]);
  const fig = { cuts: 1, voiced: 1, drawn: 0.7, right: 0.7, wrong: 0, within50: 0.97, otherDrawn: 0.01, late: 0 };
  const sp = { jumps: 1, offRef: 1, missed: 0.1, rms: 30, medianAbs: 3, within50: 0.97 } as Fig;
  const sc = (o: Partial<Scores6> = {}): Scores6 =>
    ({
      r4: { added: 0, lag: 20, leapLag: 95, jitter: 4, falseVoiced: 0.01 } as Scores3,
      speech: { clean: sp, snr20: sp },
      cuts: { clean: fig, snr20: fig },
      after: { clean: fig, snr20: fig },
      starts: Object.fromEntries(['DEMAND', ...NOISES].map((k) => [k, { n: 100, first: 0, two: 0, frames: 0 }])),
      synth: Object.fromEntries(['held', 'hum', 'syllables over hum'].map((k) => [k, { ok: 2, n: 2, failed: [] }])),
      rooms: { n: 1, worst: 0, over: 0 },
      same: Object.fromEntries([...CONDS, 'pause clean', 'pause snr20'].map((k) => [k, [20, 20]])) as Scores6['same'],
      ...o,
    }) as Scores6;
  const good: CutBoot = { clean: { difference: 0.05, ci: [0.03, 0.07] }, snr20: { difference: 0.05, ci: [0.03, 0.07] } };
  const fails = (x: Scores6, b = good) => Object.entries(checks6(x, sc(), b)).filter(([, v]) => !v).map(([k]) => k.slice(0, 2));
  t('checks: all pass', fails(sc()), []);
  t('checks: V1, V2', fails(sc(), { ...good, snr20: { difference: 0.029, ci: [0.009, 0.05] } }), ['V1', 'V2']);
  t('checks: V3', fails(sc({ cuts: { clean: { ...fig, otherDrawn: 0.016 }, snr20: fig } })), ['V3']);
  t('checks: N1', fails(sc({ starts: { ...sc().starts, DEMAND: { n: 100, first: 6, two: 6, frames: 9 } } })), ['N1']);
  t('checks: N2', fails(sc({ starts: { ...sc().starts, brown: { n: 100, first: 2, two: 2, frames: 9 } } })), ['N2']);
  t('checks: N3', fails(sc({ rooms: { n: 1, worst: 0.01, over: 1 } })), ['N3']);
  t('checks: P1, P2', fails(sc({ same: { ...sc().same, clean: [19, 20], 'pause clean': [16, 20] } })), ['P1', 'P2']);
  t('checks: S1', fails(sc({ synth: { ...sc().synth, hum: { ok: 1, n: 2, failed: [] } } })), ['S1']);
  t('checks: R', fails(sc({ speech: { clean: { ...sp, jumps: 1.6, missed: 0.12, rms: 34 }, snr20: sp }, r4: { ...sc().r4, added: 20, jitter: 5, falseVoiced: 0.02 } })), ['R1', 'R2', 'R3', 'R4', 'R5', 'R6']);
  // synthetic starts through the tracker: 0.3 s passes held vowels, hum and syllables over hum; the fricative gap stays, as registered
  const syn = synthStarts(await tracker(), 'rehearsal');
  const ok = (g: string, c: Cand) => {
    const it = syn.filter((x) => x.group === g);
    return [it.filter((x) => synthOk(x, run5(x.raw, settingsOf(c.spec)), c.spec.floorWaitS!).ok).length, it.length];
  };
  for (const g of ['held', 'hum', 'syllables over hum']) t(`${g}: every item drawn at 0.3 s`, ((v) => v[0] === v[1])(ok(g, w3)), true);
  console.log('fricative as the first floor:', JSON.stringify(ok('fricative', w3)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  if (argv[0] === '--shard') await shard(Number(argv[1]), argv[2], argv[3] as Split);
  else if (argv[0] === '--selftest') await selftest();
  else if (argv[0] === '--hashes') console.log(JSON.stringify(codeHashes(), null, 1));
  else await main(argv[0], argv[1], argv[2], argv[3]);
}
