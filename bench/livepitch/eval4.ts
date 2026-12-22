// Round 4 of the live pitch line: a calmer line that is also accurate (docs/research/prereg-live-pitch-round4.md).
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/eval4.ts WORK explore|confirm [frozen4.json]
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/eval4.ts --selftest [full]   (synthetic only)
// WORK holds the audio of fetch4.py. As round 3 (eval3.ts, whose items, measures and part C checks this reuses): stage 1 runs the app's
// streaming tracker once per item (cached in WORK/cache4_<set>.json), stage 2 the app's Classifier with each pipeline. New: accuracy
// against offline pYIN on clean read speech (rms, median absolute error, share within 50 cents; registered checks) and the same with
// the best alignment within 30 ms per speaker (reported).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadDsp } from '../../app/src/lib/dsp.ts';
import { PitchStream } from '../../app/src/lib/livepitch.ts';
import { added, med, run, settingsOf, type Cand, type Item, type Raw, type Shown, type Spec } from './eval2.ts';
import { CURRENT, checksC, errorItem, osc, score3, syllableItem, type Item3, type Scores3, type Syl } from './eval3.ts';
import { LEAD_S, glide, rng, steady, step, voice } from './synth.ts';

const RATE = 16000;
const OSC_RATE = 48000;

// ---------- pipelines ----------
/** The comparator: the pipeline shipped on main when this round was registered (round 2's; part C was held). Pinned. */
export const SHIPPED: Cand = { ...CURRENT, label: 'shipped (round 2: no gate, no smoother; holdOct 8, octave reference = last frame, kept 400 ms)' };
/** Part C of round 3 exactly as frozen and scored (bench/livepitch/frozen3.json C.candidate). Reported only. */
export const PARTC: Cand = {
  label: 'part C as scored in round 3 (gate 10 dB/80 ms, 1 s floor, seeded; median 3; One Euro 0.5 Hz, beta 0.5)',
  spec: { theta: 0, marginDb: 10, minRun: 8, medianN: 3, oneEuro: { minCutoff: 0.5, beta: 0.5 }, floorS: 1, floorRun: 5, seed: true, holdOct: 8, octRefS: 0.4, octRefN: 1 },
  changes: 0,
  gated: true,
};
/** Part C's gate with the start-of-session fix (`floorFirst`: nothing is shown before the noise floor exists), no smoothing yet. */
const GATE: Spec = { ...PARTC.spec, medianN: 1, oneEuro: null, floorFirst: true };
/** The registered candidates, in tie order: the proposal (no median, One Euro 0.5 Hz, beta 5), the grid's two other betas, and part
 *  C's smoothing with the fix. Every one has the start-of-session fix. */
export const candidates4 = (): Cand[] => [
  ...[5, 2, 10].map((beta) => ({
    label: `gate (part C's, floor first); no median; One Euro 0.5 Hz, beta ${beta}`,
    spec: { ...GATE, oneEuro: { minCutoff: 0.5, beta } },
    changes: beta === 5 ? 0 : 1,
    gated: true,
  })),
  { label: `gate (part C's, floor first); median 3; One Euro 0.5 Hz, beta 0.5 (part C's smoothing)`, spec: { ...GATE, medianN: 3, oneEuro: { minCutoff: 0.5, beta: 0.5 } }, changes: 1, gated: true },
];
/** Reported only: part C as scored, and the proposal without the start-of-session fix (what the fix itself changes). */
export const reportOnly = (): Cand[] => [PARTC, { ...candidates4()[0], label: 'proposal without the start-of-session fix (floorFirst off)', spec: { ...candidates4()[0].spec, floorFirst: false } }];

// ---------- accuracy ----------
export interface Acc {
  rms: number;
  medianAbs: number;
  within50: number;
  frames: number;
}
const accOf = (e: number[]): Acc => {
  const a = e.map(Math.abs).sort((p, q) => p - q);
  return {
    rms: Math.sqrt(a.reduce((s, v) => s + v * v, 0) / Math.max(1, a.length)),
    medianAbs: a.length ? med(a) : NaN,
    within50: a.filter((v) => v <= 50).length / Math.max(1, a.length),
    frames: a.length,
  };
};
/** Errors (cents) of the counted frames against offline pYIN of the clean audio, on frames both call voiced; with `d`, against the
 *  reference d frames earlier (the line drawn d frames late). */
export function errors(y: number[], ref: number[], d = 0): number[] {
  const e: number[] = [];
  for (let i = d; i < Math.min(y.length, ref.length); i++) if (y[i] > 0 && ref[i - d] > 0) e.push(1200 * Math.log2(y[i] / ref[i - d]));
  return e;
}
/** Accuracy on the speech items of one condition, pooled over frames; `tolerant`: per speaker the delay of 0-30 ms (0-3 frames) with
 *  the lowest rms. Also returns the delays chosen. */
export function accuracy(items: Item[], runner: (raw: Raw) => Shown, cond: string, tolerant: boolean): Acc & { delays: number[] } {
  const all: number[] = [];
  const delays: number[] = [];
  for (const it of items) {
    if (it.kind !== 'speech' || it.cond !== cond) continue;
    const y = runner(it.raw).y;
    let best = errors(y, it.ref, 0);
    let bd = 0;
    if (tolerant)
      for (let d = 1; d <= 3; d++) {
        const e = errors(y, it.ref, d);
        if (accOf(e).rms < accOf(best).rms) {
          best = e;
          bd = d;
        }
      }
    all.push(...best);
    delays.push(bd * 10);
  }
  return { ...accOf(all), delays };
}
export interface Scores4 extends Scores3 {
  acc: Acc;
  accTolerant: Acc & { delays: number[] };
  acc20: Acc;
}
export function score4(items: Item3[], runner: (raw: Raw) => Shown): Scores4 {
  const s = score3(items, runner) as Scores4;
  const { delays: _d, ...a } = accuracy(items, runner, 'clean', false);
  s.acc = a;
  s.accTolerant = accuracy(items, runner, 'clean', true);
  const { delays: _e, ...b } = accuracy(items, runner, 'snr20', false);
  s.acc20 = b;
  return s;
}

/** Margins of the accuracy checks (registered). */
export const MARGIN = { rms: 15, medianAbs: 10, within50: 0.05 };
/** Round 3's part C checks (1-7, 10; missed voice reported) and the accuracy checks A1-A3 on clean read speech. */
export function checks4(s: Scores4, sh: Scores4): Record<string, boolean> {
  return {
    ...checksC(s, sh),
    'A1 rms error vs offline pYIN, clean, <= shipped + 15 cents': s.acc.rms <= sh.acc.rms + MARGIN.rms,
    'A2 median absolute error, clean, <= shipped + 10 cents': s.acc.medianAbs <= sh.acc.medianAbs + MARGIN.medianAbs,
    'A3 share within 50 cents, clean, >= shipped - 5 points': s.acc.within50 >= sh.acc.within50 - MARGIN.within50,
  };
}
type Row = { c: Cand; s: Scores4; ch: Record<string, boolean>; pass: boolean };
/** Explore choice: among candidates passing every check, the fewest on-screen jumps on clean speech; within 0.5 a minute of it, the
 *  lowest clean rms error; then the order of candidates4() (the proposal first). */
export function choose4(rows: Row[]) {
  const ok = rows.filter((r) => r.pass);
  if (!ok.length) return null;
  const best = Math.min(...ok.map((r) => r.s.glitch.clean));
  const tie = ok.filter((r) => r.s.glitch.clean <= best + 0.5);
  const order = candidates4().map((c) => c.label);
  tie.sort((a, b) => a.s.acc.rms - b.s.acc.rms || order.indexOf(a.c.label) - order.indexOf(b.c.label));
  return tie[0];
}

/** Files frozen4.json records by sha256 (crates/dsp by its git tree, in the workflow). */
export const CODE = [
  'bench/livepitch/eval4.ts',
  'bench/livepitch/eval3.ts',
  'bench/livepitch/eval2.ts',
  'bench/livepitch/current_livepitch.ts',
  'bench/livepitch/fetch4.py',
  'bench/livepitch/synth.ts',
  'bench/livepitch/ts-resolve.mjs',
  'bench/livepitch/speakers4.json',
  'app/src/lib/livepitch.ts',
  'app/src/lib/livetrace.ts',
  'app/src/lib/dsp.ts',
];
const repo = new URL('../../', import.meta.url);
export const codeHashes = () =>
  Object.fromEntries(CODE.map((f) => [f, createHash('sha256').update(readFileSync(new URL(f, repo))).digest('hex')]));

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
const sylOf = (seq: [number, number, number, number][]): Syl[] =>
  seq.map(([a, b, hz, err]) => ({ a: Math.round(a * 100), b: Math.round(b * 100), hz, ...(err ? { err } : {}) }));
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

// ---------- stage 1 (as eval3.ts, new pitches, seeds and mixing) ----------
async function stage1(work: string, split: string): Promise<Item3[]> {
  const cache = `${work}/cache4_${split}.json`;
  if (work !== '-' && existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'));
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
  // round 1-3 seeds: 1-8; rehearsal: seen before registration, never scored for a decision
  const seed = { rehearsal: 9, explore: 10, confirm: 11 }[split]!;
  const bases = { rehearsal: [120, 175, 240, 310], explore: [130, 185, 245, 305], confirm: [115, 160, 205, 265, 335] }[split]!;
  for (const b of bases) {
    const add = (kind: Item['kind'], c: (t: number) => number, dur: number, size?: number) => {
      const x = voice(c, dur, RATE, seed * 1000 + items.length);
      items.push({ kind, name: `${kind}${b}${size ?? ''}`, base: b, size, raw: tracked(x), ref: offline(x) });
    };
    add('steady', steady(b), 3 + LEAD_S);
    for (const s of [-12, -7, -5, -3, 3, 5, 7, 12]) add('step', step(b, s), 2 + LEAD_S, s);
    for (const s of [-12, 12]) add('glide', glide(b, s), 2 + LEAD_S, s);
  }
  const sylBases = { rehearsal: [170, 230, 290], explore: [172, 232, 292], confirm: [155, 215, 275, 330] }[split]!;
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
    const x = all.subarray(0, 60 * RATE); // file seconds 0-60 (recording 200-260 s); from its first frame, as a room at the start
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
    const r = rng(hash(`livepitch4:${split}:${w}`));
    const nName = noises[Math.floor(r() * noises.length)];
    const nAll = noiseAudio.get(nName)!;
    const offS = Math.floor(r() * nAll.length);
    const nz = Float32Array.from({ length: x.length }, (_, i) => nAll[(offS + i) % nAll.length]);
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
const pct = (v: number | undefined) => (v === undefined ? '-' : (100 * v).toFixed(1));
const fx = (v: number | undefined, d: number) => (v === undefined ? '-' : v.toFixed(d));
const strip = (s: Scores4) => ({ ...s, perStep: undefined, perGlide: undefined });
const accLine = (a: Acc) => `rms ${a.rms.toFixed(1)} c, median ${a.medianAbs.toFixed(1)} c, within 50 c ${pct(a.within50)} % (${a.frames} frames)`;
const line = (n: string, s: Scores4) =>
  `${n}\n   accuracy clean: ${accLine(s.acc)} | best delay within 30 ms: ${accLine(s.accTolerant)} | 20 dB: ${accLine(s.acc20)}\n   jitter ${s.jitter.toFixed(1)} c | lag ${s.stepLag}/${s.glideLag.toFixed(0)} ms, leap ${s.leapLag} | added ${s.added!.toFixed(0)} | false voiced ${pct(s.falseVoiced)} % (steady ${pct(s.falseVoicedSteady)}, onset ${pct(s.falseVoicedOnset)}) | missed ${pct(s.missed.clean)}/${pct(s.missed.snr30)}/${pct(s.missed.snr20)}/${pct(s.missed.snr10)} % | on-screen jumps ${fx(s.glitch.clean, 2)}/${fx(s.glitch.snr20, 2)} /min | offref ${fx(s.offRef.clean, 2)} | rms (all conditions) ${['clean', 'snr30', 'snr20', 'snr10'].map((k) => fx(s.rmsCents[k], 0)).join('/')} c | onset false octave ${pct(s.onsetFalseOct)} % | onset errors drawn ${pct(s.errorDrawn)} %`;

async function main(work: string, split: string, frozenPath?: string) {
  if (!['explore', 'confirm'].includes(split)) throw new Error('set: explore | confirm');
  const out: Record<string, unknown> = { split, commit: process.env.GITHUB_SHA ?? null, code: codeHashes() };
  let frozen: { candidate: Cand; code: Record<string, string> } | null = null;
  if (split === 'confirm') {
    const done = new URL('bench/livepitch/results/results4_confirm.json', repo);
    if (existsSync(done)) throw new Error(`confirm already scored: ${done.pathname} exists`);
    frozen = JSON.parse(readFileSync(frozenPath!, 'utf8'));
    const now = codeHashes();
    const diff = Object.keys(frozen!.code).filter((f) => frozen!.code[f] !== now[f]);
    if (diff.length) throw new Error(`code changed since the freeze: ${diff.join(', ')}`);
    if (!frozen!.candidate) throw new Error('no candidate passed explore: no confirm run');
  }
  const items = await stage1(work, split);
  const sh = score4(items, (r) => run(r, settingsOf(SHIPPED.spec)));
  sh.added = 0;
  out.appDefaultEqualsComparator = JSON.stringify(strip({ ...score4(items, (r) => run(r, {})), added: 0 })) === JSON.stringify(strip(sh));
  const scoreRow = (c: Cand): Row => {
    const s = score4(items, (r) => run(r, settingsOf(c.spec)));
    s.added = added(s, sh);
    const ch = checks4(s, sh);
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
  console.log(line(`COMPARATOR: ${SHIPPED.label}`, sh));
  console.log('app default = comparator:', out.appDefaultEqualsComparator);
  out.comparator = { label: SHIPPED.label, spec: SHIPPED.spec, ...strip(sh) };
  const rep = reportOnly().map(scoreRow);
  if (split === 'explore') {
    const rows = candidates4().map(scoreRow);
    show('round 4 explore: the registered candidates', rows);
    show('reported only', rep);
    const win = choose4(rows);
    out.rows = dump(rows);
    out.reported = dump(rep);
    out.chosen = win ? { label: win.c.label, spec: win.c.spec } : null;
    console.log('\nchosen for confirm:', win?.c.label ?? 'none passes: no confirm run, nothing shipped');
  } else {
    const c = frozen!.candidate;
    const rows = [scoreRow(c)];
    const others = candidates4().filter((x) => x.label !== c.label).map(scoreRow);
    show('round 4 confirm: the frozen candidate (decides)', rows);
    show('reported only (not deciding)', [...others, ...rep]);
    const s = rows[0].s;
    const pts = (k: string) => (100 * (s.missed[k] - sh.missed[k])).toFixed(1);
    console.log(`missed voice over shipped: clean ${pts('clean')} points, 30 dB ${pts('snr30')}, 20 dB ${pts('snr20')}, 10 dB ${pts('snr10')}`);
    out.rows = dump(rows);
    out.reported = dump([...others, ...rep]);
    out.decision = rows[0].pass ? `ship: ${c.label}` : `do not ship: ${c.label}`;
    console.log('\ndecision:', out.decision);
  }
  writeFileSync(`${work}/results4_${split}.json`, JSON.stringify(out, null, 1));
}

// Self-test on synthetic inputs only.
async function selftest(full: boolean) {
  const t = (n: string, v: number | boolean, want: number | boolean) => {
    if (v !== want) throw new Error(`${n}: ${v}, want ${want}`);
    console.log('ok', n, v);
  };
  // accuracy: a line drawn 2 frames late is 0 cents off with the best delay, not without it
  const ref = Array.from({ length: 200 }, (_, i) => (i % 50 < 40 ? 150 * 2 ** ((i % 50) / 120) : 0));
  const late = ref.map((_, i) => (i >= 2 && ref[i - 2] > 0 && ref[i] > 0 ? ref[i - 2] : 0));
  const item = (y: number[]): Item => ({ kind: 'speech', name: 'x', cond: 'clean', raw: { f: y, vp: y.map((f) => (f > 0 ? 0.9 : 0)), db: y.map((f) => (f > 0 ? -20 : -60)) }, ref });
  const exact = (r: Raw): Shown => ({ frames: [], y: r.f, flagged: [], redraws: 0 });
  t('accuracy: exact line', accuracy([item(ref)], exact, 'clean', false).rms, 0);
  t('accuracy: late line, no delay > 0', accuracy([item(late)], exact, 'clean', false).rms > 0, true);
  t('accuracy: late line, best delay', accuracy([item(late)], exact, 'clean', true).rms, 0);
  t('accuracy: delay chosen', accuracy([item(late)], exact, 'clean', true).delays[0], 20);
  t('within 50 cents', accOf([10, -40, 60, 200]).within50, 0.5);
  t('median abs', accOf([10, -40, 60, 200]).medianAbs, 50);
  // the candidates: every one has the start-of-session fix and part C's gate; the proposal is first
  for (const c of candidates4()) t(`${c.label}: floorFirst, gate`, c.spec.floorFirst === true && c.spec.marginDb === 10 && c.spec.minRun === 8 && c.spec.seed === true, true);
  t('proposal: no median, beta 5', candidates4()[0].spec.medianN === 1 && candidates4()[0].spec.oneEuro?.beta === 5, true);
  t('part C spec = frozen3.json', JSON.stringify(PARTC.spec) === JSON.stringify(JSON.parse(readFileSync(new URL('bench/livepitch/frozen3.json', repo), 'utf8')).C.candidate.spec), true);
  t('shipped = round 3 comparator', JSON.stringify(SHIPPED.spec) === JSON.stringify(CURRENT.spec), true);
  // the choice rule on made-up rows
  const mk = (k: number, glitch: number, rmsC: number, pass = true) => ({ c: candidates4()[k], s: { glitch: { clean: glitch }, acc: { rms: rmsC } } as unknown as Scores4, ch: {}, pass });
  t('choice: fewest jumps', choose4([mk(0, 3, 40), mk(1, 2, 45)])!.c.label === candidates4()[1].label, true);
  t('choice: within 0.5 a minute, lower rms', choose4([mk(0, 2.4, 40), mk(1, 2, 45)])!.c.label === candidates4()[0].label, true);
  t('choice: a failing candidate is never chosen', choose4([mk(0, 3, 40), mk(1, 1, 30, false)])!.c.label === candidates4()[0].label, true);
  t('choice: none passes', choose4([mk(0, 3, 40, false)]), null as unknown as boolean);
  t('code hashes', Object.keys(codeHashes()).length, CODE.length);
  if (full) {
    // the rehearsal's synthetic items and the app's synthetic test recording (fixture.wav, a TTS voice): no recorded speech
    const items = await stage1('-', 'rehearsal');
    const dsp = await loadDsp(readFileSync(new URL('../../app/public/data/dsp.wasm', import.meta.url)));
    const b = readFileSync(new URL('app/tests/fixtures/fixture.wav', repo));
    let o = 12;
    while (b.toString('ascii', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4);
    const x = Float32Array.from({ length: b.readUInt32LE(o + 4) / 2 - 13 * RATE }, (_, i) => b.readInt16LE(o + 8 + 2 * (i + 13 * RATE)) / 32768);
    const raw: Raw = { f: [], vp: [], db: [] };
    const s = new PitchStream((p, r) => dsp.f0TrackVp(p, r), RATE, {}, (f, vp, db) => (raw.f.push(f), raw.vp.push(vp), raw.db.push(db)));
    for (let i = 0; i < x.length; i += 128) s.push(x.subarray(i, i + 128));
    items.push({ kind: 'speech', name: 'fixture', cond: 'clean', raw, ref: Array.from(dsp.f0Track(x, RATE)) });
    const sh = score4(items, (r) => run(r, settingsOf(SHIPPED.spec)));
    sh.added = 0;
    for (const c of [SHIPPED, ...candidates4(), ...reportOnly()]) {
      const sc = score4(items, (r) => run(r, settingsOf(c.spec)));
      sc.added = added(sc, sh);
      console.log(line(c.label, sc));
      const ch = checks4(sc, sh);
      console.log('   synthetic-only checks failing (A1-A3 on the TTS fixture; jumps, noise and missed voice need real audio):', Object.entries(ch).filter(([, v]) => !v).map(([k]) => k).join('; ') || 'none');
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  if (argv[0] === '--selftest') await selftest(argv[1] === 'full');
  else if (argv[0] === '--hashes') console.log(JSON.stringify(codeHashes(), null, 1));
  else await main(argv[0], argv[1], argv[2]);
}
