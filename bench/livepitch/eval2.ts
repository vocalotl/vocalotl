// Round 2 of the live pitch smoothing and voicing gate (docs/research/prereg-live-pitch-smoothing-2.md).
//   node --experimental-transform-types bench/livepitch/eval2.ts WORK explore|confirm [frozen2.json]
//   node --experimental-transform-types bench/livepitch/eval2.ts --selftest   (synthetic inputs only: checks the measures)
// WORK holds the audio of fetch2.py (speech/<set>/*.wav, noise/<set>/*.wav). Stage 1 runs the app's streaming tracker once per item
// (raw F0, voicing probability, level per frame; cached in WORK/cache2_<set>.json); stage 2 runs the app's Classifier with each candidate
// on the cached frames. Changes from round 1 (bench/livepitch/eval.ts): the comparator is the shipped pipeline; glitches are counted as
// drawn on screen (PitchTrace.svelte joins counted readings up to 2 frames apart, any flagged frame lifts the pen, and every change to
// a frame already drawn counts); noise items include a sudden onset; the candidates are the 8 of the pre-registration.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { loadDsp } from '../../app/src/lib/dsp.ts';
import { Classifier, OneEuro, Pass, PitchStream, type Frame, type Settings } from '../../app/src/lib/livepitch.ts';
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
export interface Cand {
  label: string;
  settings: Partial<Settings>;
  /** New features over round 1's candidate (for the tie rule). */
  changes: number;
}
const smooth = { medianN: 3, smoother: () => new OneEuro(0.5, 0.5) };
export const SHIPPED: Cand = { label: 'SHIPPED (no gate, no smoother)', settings: { theta: 0, marginDb: null, minRun: 1, medianN: 1, smoother: () => new Pass() }, changes: 0 };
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
          settings: { ...gate, ...smooth, floorS, floorRun: floorS === 3 ? 1 : 5, seed },
          changes: (gate.marginDb === 10 ? 0 : 1) + (floorS === 3 ? 0 : 1) + (seed ? 1 : 0),
        });
  return out;
}

// ---------- run ----------
export interface Shown {
  y: number[]; // Hz of the drawn line, 0 = not on the line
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
 * Glitches as drawn on screen: frames i on the line whose line, within the last 3 frames (30 ms), moved more than 2 st while the
 * voiced reference did not move at least half as far within the last 130 ms. The line joins counted readings up to 2 frames apart and
 * any flagged frame lifts the pen (PitchTrace.svelte), so the earlier point is the earliest joined point among frames i-3 to i-1.
 * Counted per frame, as in round 1.
 */
export function glitchesOnScreen(s: Shown, ref: number[]): number {
  const { y, flagged } = s;
  let n = 0;
  for (let i = 1; i < y.length; i++) {
    if (!(y[i] > 0)) continue;
    let j = -1;
    let last = i;
    for (let k = i - 1; k >= Math.max(0, i - 3); k--) {
      if (flagged[k]) break;
      if (y[k] > 0) {
        if (last - k > 2) break;
        j = k;
        last = k;
      }
    }
    if (j < 0) continue;
    const jump = Math.abs(stv(y[i]) - stv(y[j]));
    if (jump <= 2) continue;
    const r = ref.slice(Math.max(0, i - 13), i + 1).filter((f) => f > 0).map(stv);
    const refMoved = r.length >= 2 ? Math.max(...r) - Math.min(...r) : 0;
    if (refMoved < jump / 2) n++;
  }
  return n;
}

export interface Scores {
  jitter: number;
  jitterRef: number;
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

/** The registered checks against the shipped pipeline (confirm); explore adds missed voice on clean speech. */
export function checks(s: Scores, sh: Scores, explore: boolean): Record<string, boolean> {
  const c: Record<string, boolean> = {
    'added latency <= 80 ms': s.added! <= 80,
    'glide lag <= 150 ms': s.lag <= 150,
    'jitter below shipped': s.jitter < sh.jitter,
    'on-screen glitches, clean speech, below shipped': s.glitch.clean < sh.glitch.clean,
    'on-screen glitches, 20 dB SNR, below shipped': s.glitch.snr20 < sh.glitch.snr20,
    'off-reference episodes, clean, <= shipped + 1/min': s.offRef.clean <= sh.offRef.clean + 1,
    'noise false voiced below shipped': s.falseVoiced < sh.falseVoiced,
    'missed voiced at 20 dB <= shipped + 5 points': s.missed.snr20 <= sh.missed.snr20 + 0.05,
  };
  if (explore) c['missed voiced, clean, <= shipped + 3 points'] = s.missed.clean <= sh.missed.clean + 0.03;
  return c;
}
/** Explore rule: among candidates passing every check, the lowest noise false voiced rate; within 0.5 points the lower clean on-screen
 *  glitch rate, then fewer new features, then the order of candidates(). */
export function choose(rows: { c: Cand; s: Scores; pass: boolean }[]) {
  const ok = rows.filter((r) => r.pass);
  ok.sort((a, b) => {
    const d = a.s.falseVoiced - b.s.falseVoiced;
    if (Math.abs(d) > 0.005) return d;
    return a.s.glitch.clean - b.s.glitch.clean || a.c.changes - b.c.changes;
  });
  return ok[0] ?? null;
}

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
    for (const s of [-7, -5, -3, 3, 5, 7]) add('step', step(b, s), 2 + LEAD_S, s);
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
  `${n} | jitter ${s.jitter.toFixed(1)} c (ref ${s.jitterRef.toFixed(1)}) | lag ${s.stepLag}/${s.glideLag.toFixed(0)} ms | added ${s.added!.toFixed(0)} | false voiced ${pct(s.falseVoiced)} % (steady ${pct(s.falseVoicedSteady)}, onset ${pct(s.falseVoicedOnset)}) | missed ${pct(s.missed.clean)}/${pct(s.missed.snr30)}/${pct(s.missed.snr20)}/${pct(s.missed.snr10)} % | on-screen glitch ${s.glitch.clean.toFixed(1)}/${s.glitch.snr20.toFixed(1)} /min | offref ${s.offRef.clean.toFixed(1)} | rms ${s.rmsCents.clean.toFixed(0)} c | flagged ${s.flaggedPerMin.clean.toFixed(1)}/min | redraws ${s.redraws.toFixed(1)}/min`;

async function main(work: string, split: string, frozenPath?: string) {
  const items = await stage1(work, split);
  const out: Record<string, unknown> = { split };
  const sh = score(items, (r) => run(r, SHIPPED.settings));
  sh.added = 0;
  // parity: the app's default classifier is the shipped pipeline
  const def = score(items, (r) => run(r, {}));
  out.appDefaultEqualsShipped = JSON.stringify(strip({ ...def, added: 0 })) === JSON.stringify(strip(sh));
  const cur = score(items, runCurrent);
  cur.added = added(cur, sh);
  const cs = split === 'explore' ? candidates() : (() => {
    const fz = JSON.parse(readFileSync(frozenPath!, 'utf8'));
    const pick = candidates().find((c) => c.label === fz.label);
    if (!pick) throw new Error(`frozen label not found: ${fz.label}`);
    return [pick, candidates()[0]];
  })();
  const rows = cs.map((c) => {
    const s = score(items, (r) => run(r, c.settings));
    s.added = added(s, sh);
    const ch = checks(s, sh, split === 'explore');
    return { c, s, ch, pass: Object.values(ch).every(Boolean) };
  });
  console.log(line(SHIPPED.label, sh));
  console.log(line('CURRENT (earlier classifier; report only)', cur));
  for (const r of rows) {
    console.log(line(r.c.label, r.s));
    console.log('   fails:', Object.entries(r.ch).filter(([, v]) => !v).map(([k]) => k).join('; ') || 'none');
  }
  console.log('app default = shipped:', out.appDefaultEqualsShipped);
  out.shipped = strip(sh);
  out.current = strip(cur);
  out.rows = rows.map((r) => ({ label: r.c.label, changes: r.c.changes, pass: r.pass, checks: r.ch, ...strip(r.s) }));
  if (split === 'explore') {
    const win = choose(rows);
    out.chosen = win?.c.label ?? null;
    console.log('\nchosen:', out.chosen ?? 'none passes');
  } else {
    out.decision = rows[0].pass ? `ship ${rows[0].c.label}` : `do not ship ${rows[0].c.label}`;
    console.log('\ndecision:', out.decision);
  }
  writeFileSync(`${work}/results2_${split}.json`, JSON.stringify(out, null, 1));
}

// Self-test on synthetic inputs only (no recorded audio): the measures see what they should.
function selftest() {
  const ref = Array(100).fill(200);
  const flat: Shown = { y: Array(100).fill(200), flagged: Array(100).fill(false), redraws: 0 };
  const jump = { ...flat, y: flat.y.map((v, i) => (i >= 50 ? v * 2 ** (3 / 12) : v)) };
  const gapJump = { ...jump, y: jump.y.map((v, i) => (i === 49 ? 0 : v)) }; // a 1-frame gap: the line is joined
  const lifted = { ...jump, flagged: jump.flagged.map((_, i) => i === 49) }; // a flagged frame lifts the pen
  const wide = { ...jump, y: jump.y.map((v, i) => (i >= 47 && i < 50 ? 0 : v)) }; // a 3-frame gap: the pen lifts
  const t = (n: string, v: number, want: number) => {
    if (v !== want) throw new Error(`${n}: ${v}, want ${want}`);
    console.log('ok', n, v);
  };
  t('flat line', glitchesOnScreen(flat, ref), 0);
  t('3 st jump, joined', glitchesOnScreen(jump, ref), 3);
  t('3 st jump the reference also makes', glitchesOnScreen(jump, ref.map((v, i) => (i >= 50 ? v * 2 ** (3 / 12) : v))), 0);
  t('3 st jump over a 1-frame gap', glitchesOnScreen(gapJump, ref) > 0 ? 1 : 0, 1);
  t('jump after a flagged frame', glitchesOnScreen(lifted, ref), 0);
  t('jump after a 3-frame gap', glitchesOnScreen(wide, ref), 0);
  // redraws: the earlier classifier redraws speech-like syllables; the shipped and candidate classifiers never do
  const syl: Raw = { f: [], vp: [], db: [] };
  for (let k = 0; k < 20; k++) {
    for (let i = 0; i < 25; i++) (syl.f.push(k % 2 ? 150 : 210), syl.vp.push(0.9), syl.db.push(-20));
    for (let i = 0; i < 8; i++) (syl.f.push(0), syl.vp.push(0), syl.db.push(-60));
  }
  t('earlier classifier redraws', runCurrent(syl).redraws > 0 ? 1 : 0, 1);
  t('shipped redraws', run(syl, SHIPPED.settings).redraws, 0);
  for (const c of candidates()) t(`${c.label} redraws`, run(syl, c.settings).redraws, 0);
}

const argv = process.argv.slice(2);
if (argv[0] === '--selftest') selftest();
else await main(argv[0], argv[1], argv[2]);
