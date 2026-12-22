// Live pitch smoothing and voicing gate (docs/research/prereg-live-pitch-smoothing.md).
//   node --experimental-transform-types bench/livepitch/eval.ts WORK explore|confirm [frozen.json]
// WORK holds the audio of fetch.py (speech/<split>/*.wav, noise/<split>/*.wav). Stage 1 runs the app's streaming tracker once per
// item (raw F0, voicing probability, level per frame; cached in WORK/cache_<split>.json); stage 2 runs the app's Classifier with
// each gate and smoother setting on the cached frames. Prints tables and writes WORK/results_<split>.json.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { loadDsp } from '../../app/src/lib/dsp.ts';
import {
  Classifier,
  OneEuro,
  Pass,
  PitchStream,
  type Settings,
  type Smoother,
} from '../../app/src/lib/livepitch.ts';
import { Classifier as Current } from './current_livepitch.ts';
import { LEAD_S, glide, rng, steady, step, voice } from './synth.ts';
const L = Math.round(LEAD_S * 100); // frames of lead-in before every synthetic voice

const RATE = 16000;
const [work, split, frozenPath] = process.argv.slice(2);
const dsp = await loadDsp(
  readFileSync(new URL('../../app/public/data/dsp.wasm', import.meta.url)),
);

// ---------- audio ----------
function readWav(p: string): Float32Array {
  const b = readFileSync(p);
  let o = 12;
  while (o < b.length) {
    const id = b.toString('ascii', o, o + 4);
    const n = b.readUInt32LE(o + 4);
    if (id === 'fmt ' && b.readUInt32LE(o + 12) !== RATE)
      throw new Error(`${p}: not ${RATE} Hz`);
    if (id === 'data') {
      const x = new Float32Array(n / 2);
      for (let i = 0; i < n / 2; i++)
        x[i] = b.readInt16LE(o + 8 + 2 * i) / 32768;
      return x;
    }
    o += 8 + n + (n & 1);
  }
  throw new Error(p);
}
const rms = (x: Float32Array) =>
  Math.sqrt(x.reduce((a, v) => a + v * v, 0) / Math.max(1, x.length));
const scale = (x: Float32Array, g: number) => x.map((v) => v * g);
const hash = (s: string) =>
  [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

interface Raw {
  f: number[];
  vp: number[];
  db: number[];
}
interface Item {
  kind: 'steady' | 'step' | 'glide' | 'noise' | 'speech';
  name: string;
  cond?: string; // speech: clean | snr10 | snr20 | snr30; noise: level
  base?: number;
  size?: number;
  raw: Raw;
  ref: number[]; // offline pYIN of the clean audio
}
function tracked(x: Float32Array): Raw {
  const raw: Raw = { f: [], vp: [], db: [] };
  const s = new PitchStream(
    (p, r) => dsp.f0TrackVp(p, r),
    RATE,
    {},
    (f, vp, db) => {
      raw.f.push(f);
      raw.vp.push(vp);
      raw.db.push(db);
    },
  );
  for (let i = 0; i < x.length; i += 128) s.push(x.subarray(i, i + 128));
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { f: raw.f.map(r), vp: raw.vp.map(r), db: raw.db.map(r) };
}
const offline = (x: Float32Array) =>
  Array.from(dsp.f0Track(x, RATE), (v) => Math.round(v * 1000) / 1000);

function stage1(): Item[] {
  const cache = `${work}/cache_${split}.json`;
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'));
  const items: Item[] = [];
  const seed = split === 'explore' ? 1 : 2;
  const bases =
    split === 'explore' ? [110, 160, 220, 300] : [95, 130, 190, 250, 340];
  for (const b of bases) {
    const add = (
      kind: Item['kind'],
      c: (t: number) => number,
      dur: number,
      size?: number,
    ) => {
      const x = voice(c, dur, RATE, seed * 1000 + items.length);
      items.push({
        kind,
        name: `${kind}${b}${size ?? ''}`,
        base: b,
        size,
        raw: tracked(x),
        ref: offline(x),
      });
    };
    add('steady', steady(b), 3 + LEAD_S);
    for (const s of [-7, -5, -3, 3, 5, 7])
      add('step', step(b, s), 2 + LEAD_S, s);
    for (const s of [-12, 12]) add('glide', glide(b, s), 2 + LEAD_S, s);
  }
  const noises = readdirSync(`${work}/noise/${split}`)
    .filter((n) => n.endsWith('.wav'))
    .sort();
  const noiseAudio = new Map(
    noises.map((n) => [n, readWav(`${work}/noise/${split}/${n}`)]),
  );
  for (const n of noises) {
    const x = noiseAudio.get(n)!.subarray(30 * RATE, 90 * RATE);
    for (const lvl of [-50, -40, -30]) {
      const y = scale(x, 10 ** (lvl / 20) / rms(x));
      items.push({
        kind: 'noise',
        name: n,
        cond: String(lvl),
        raw: tracked(y),
        ref: [],
      });
    }
  }
  for (const w of readdirSync(`${work}/speech/${split}`)
    .filter((n) => n.endsWith('.wav'))
    .sort()) {
    const x = readWav(`${work}/speech/${split}/${w}`);
    const ref = offline(x);
    // speech level: RMS over the frames offline pYIN calls voiced
    let e = 0;
    let m = 0;
    ref.forEach((f, i) => {
      if (f > 0)
        for (
          let k = Math.max(0, (i - 1) * 160);
          k < Math.min(x.length, (i + 1) * 160);
          k++
        ) {
          e += x[k] * x[k];
          m++;
        }
    });
    const sLvl = Math.sqrt(e / m);
    const r = rng(hash(w));
    const nName = noises[Math.floor(r() * noises.length)];
    const nAll = noiseAudio.get(nName)!;
    const off = Math.floor(r() * (nAll.length - x.length - 1));
    const nz = nAll.subarray(off, off + x.length);
    const nr = rms(nz);
    items.push({
      kind: 'speech',
      name: w,
      cond: 'clean',
      raw: tracked(x),
      ref,
    });
    for (const snr of [10, 20, 30]) {
      const g = sLvl / 10 ** (snr / 20) / nr;
      const y = x.map((v, i) => v + g * nz[i]);
      items.push({
        kind: 'speech',
        name: `${w}+${nName}`,
        cond: `snr${snr}`,
        raw: tracked(y),
        ref,
      });
    }
    console.error('tracked', w);
  }
  writeFileSync(cache, JSON.stringify(items));
  return items;
}

// ---------- candidates ----------
class Ema implements Smoother {
  #y: number | null = null;
  constructor(readonly a: number) {}
  step(x: number) {
    return (this.#y = this.#y === null ? x : this.#y + this.a * (x - this.#y));
  }
}
class Kalman implements Smoother {
  // constant velocity, white acceleration q (st/s^2)^2 per s, measurement SD r (st)
  #p = 0;
  #v = 0;
  #P = [0, 0, 0, 0];
  #init = false;
  constructor(
    readonly q: number,
    readonly r: number,
  ) {}
  step(x: number) {
    const dt = 0.01;
    if (!this.#init) {
      this.#init = true;
      this.#p = x;
      this.#v = 0;
      this.#P = [this.r * this.r, 0, 0, 100];
      return x;
    }
    let [a, b, c, d] = this.#P; // [[a b][c d]]
    const p = this.#p + dt * this.#v;
    // P = F P F' + Q
    const q = this.q * this.q;
    const a1 = a + dt * (b + c) + dt * dt * d + (q * dt ** 4) / 4;
    const b1 = b + dt * d + (q * dt ** 3) / 2;
    const c1 = c + dt * d + (q * dt ** 3) / 2;
    const d1 = d + q * dt * dt;
    const S = a1 + this.r * this.r;
    const k0 = a1 / S;
    const k1 = c1 / S;
    const y = x - p;
    this.#p = p + k0 * y;
    this.#v = this.#v + k1 * y;
    a = (1 - k0) * a1;
    b = (1 - k0) * b1;
    c = c1 - k1 * a1;
    d = d1 - k1 * b1;
    this.#P = [a, b, c, d];
    return this.#p;
  }
}
type Cand = {
  family: string;
  label: string;
  medianN: number;
  smoother: () => Smoother;
};
function candidates(): Cand[] {
  const out: Cand[] = [
    { family: 'RAW', label: 'RAW', medianN: 1, smoother: () => new Pass() },
  ];
  const al = [0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6];
  for (const a of al)
    out.push({
      family: 'EMA',
      label: `EMA a=${a}`,
      medianN: 1,
      smoother: () => new Ema(a),
    });
  for (const n of [3, 5, 7])
    for (const a of al)
      out.push({
        family: 'MED+EMA',
        label: `MED${n}+EMA a=${a}`,
        medianN: n,
        smoother: () => new Ema(a),
      });
  for (const n of [1, 5])
    for (const q of [50, 100, 200, 400, 800, 1600])
      for (const r of [0.1, 0.2, 0.3, 0.5])
        out.push({
          family: 'KAL',
          label: `${n > 1 ? 'MED5+' : ''}KAL q=${q} r=${r}`,
          medianN: n,
          smoother: () => new Kalman(q, r),
        });
  for (const n of [3, 5, 7])
    for (const mc of [0.5, 1, 1.5, 2, 3, 5])
      for (const b of [0, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5])
        out.push({
          family: 'MED+1EURO',
          label: `MED${n}+1EURO mc=${mc} b=${b}`,
          medianN: n,
          smoother: () => new OneEuro(mc, b),
        });
  return out;
}
const FAMILY_ORDER = ['RAW', 'EMA', 'MED+EMA', 'KAL', 'MED+1EURO'];

// ---------- run and score ----------
type Gate = Pick<Settings, 'theta' | 'marginDb' | 'minRun'>;
interface Shown {
  y: number[]; // Hz, 0 = not shown
  redraws: number; // already shown frames changed later
  fills: number;
}
function run(raw: Raw, gate: Gate, c: Cand): Shown {
  const cls = new Classifier({
    ...gate,
    medianN: c.medianN,
    smoother: c.smoother,
  });
  let fills = 0;
  for (let i = 0; i < raw.f.length; i++)
    if (cls.push(raw.f[i], raw.vp[i], raw.db[i]) !== null) fills++;
  return {
    y: cls.frames.map((f) => (f.st === 'ok' ? f.f : 0)),
    redraws: 0,
    fills,
  };
}
function runCurrent(raw: Raw): Shown {
  const cls = new Current();
  let redraws = 0;
  for (let i = 0; i < raw.f.length; i++) {
    const r = cls.push(raw.f[i]);
    if (r !== null) redraws++;
  }
  return {
    y: cls.frames.map((f) => (f.st === 'ok' ? f.f : 0)),
    redraws,
    fills: 0,
  };
}
const stv = (hz: number) => 12 * Math.log2(hz / 100);
const med = (v: number[]) => {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const sd = (v: number[]) => {
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(
    v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1),
  );
};

interface Scores {
  jitter: number;
  jitterRef: number;
  stepLag: number;
  glideLag: number;
  lag: number;
  added?: number;
  falseVoiced: number;
  missed: Record<string, number>;
  glitch: Record<string, number>;
  offRef: Record<string, number>;
  rmsCents: Record<string, number>;
  redraws: number;
  fills: number;
  perStep: number[];
  perGlide: number[];
}
function score(items: Item[], runner: (raw: Raw) => Shown): Scores {
  const jit: number[] = [];
  const jitRef: number[] = [];
  const steps: number[] = [];
  const glides: number[] = [];
  let fv = 0;
  let fvN = 0;
  const miss: Record<string, [number, number]> = {};
  const gl: Record<string, [number, number]> = {};
  const off: Record<string, number> = {};
  const err: Record<string, [number, number]> = {};
  let redraws = 0;
  let fills = 0;
  let minutes = 0;
  for (const it of items) {
    const s = runner(it.raw);
    redraws += s.redraws;
    fills += s.fills;
    const y = s.y;
    if (it.kind === 'steady') {
      const v = y
        .slice(L + 50, L + 251)
        .filter((f) => f > 0)
        .map((f) => 1200 * Math.log2(f));
      jit.push(v.length > 10 ? sd(v) : NaN);
      jitRef.push(
        sd(
          it.ref
            .slice(L + 50, L + 251)
            .filter((f) => f > 0)
            .map((f) => 1200 * Math.log2(f)),
        ),
      );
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
        const tau =
          LEAD_S + 0.5 + Math.min(1, Math.max(0, (stv(y[i]) - b) / it.size!));
        d.push((i * 0.01 - tau) * 1000);
      }
      glides.push(d.length ? med(d) : 1000);
    } else if (it.kind === 'noise') {
      fv += y.filter((f) => f > 0).length;
      fvN += y.length;
    } else {
      const c = it.cond!;
      const ref = it.ref;
      miss[c] ??= [0, 0];
      gl[c] ??= [0, 0];
      err[c] ??= [0, 0];
      off[c] ??= 0;
      let run = 0;
      for (let i = 0; i < Math.min(ref.length, y.length); i++) {
        if (ref[i] > 0) {
          miss[c][1]++;
          if (!(y[i] > 0)) miss[c][0]++;
        }
        if (ref[i] > 0 && y[i] > 0) {
          const e = 1200 * Math.log2(y[i] / ref[i]);
          err[c][0] += e * e;
          err[c][1]++;
          if (Math.abs(e) > 200) run++;
          else {
            if (run >= 5) off[c]++;
            run = 0;
          }
        } else {
          if (run >= 5) off[c]++;
          run = 0;
        }
        if (
          i >= 3 &&
          y[i] > 0 &&
          y[i - 1] > 0 &&
          y[i - 2] > 0 &&
          y[i - 3] > 0 &&
          Math.abs(stv(y[i]) - stv(y[i - 3])) > 2
        ) {
          // in the reference if the voiced reference moved at least half as far within the last 130 ms (a smoother shows a real
          // jump late, never early)
          const jump = Math.abs(stv(y[i]) - stv(y[i - 3]));
          const r = ref
            .slice(Math.max(0, i - 13), i + 1)
            .filter((f) => f > 0)
            .map(stv);
          const refMoved = r.length >= 2 ? Math.max(...r) - Math.min(...r) : 0;
          if (refMoved < jump / 2) gl[c][0]++;
        }
      }
      if (run >= 5) off[c]++;
      gl[c][1] += y.length / 6000;
      if (c === 'clean') minutes += y.length / 6000;
    }
  }
  const stepLag = med(steps);
  const glideLag = med(glides);
  const per = (o: Record<string, [number, number]>) =>
    Object.fromEntries(Object.entries(o).map(([k, [a, b]]) => [k, a / b]));
  const offPm: Record<string, number> = {};
  for (const k of Object.keys(off)) offPm[k] = off[k] / gl[k][1];
  return {
    jitter: med(jit),
    jitterRef: med(jitRef),
    stepLag,
    glideLag,
    lag: Math.max(stepLag, glideLag),
    falseVoiced: fv / Math.max(1, fvN),
    missed: per(miss),
    glitch: per(gl),
    offRef: offPm,
    rmsCents: Object.fromEntries(
      Object.entries(err).map(([k, [a, b]]) => [k, Math.sqrt(a / b)]),
    ),
    redraws: redraws / Math.max(1e-9, minutes),
    fills: fills / Math.max(1e-9, minutes),
    perStep: steps,
    perGlide: glides,
  };
}
const added = (s: Scores, raw: Scores) =>
  Math.max(
    med(s.perStep.map((v, i) => v - raw.perStep[i])),
    med(s.perGlide.map((v, i) => v - raw.perGlide[i])),
  );

// ---------- main ----------
const items = stage1();
const sub = (k: Item['kind'][]) => items.filter((i) => k.includes(i.kind));
const NO_GATE: Gate = { theta: 0, marginDb: null, minRun: 1 };
const RAWC = candidates()[0];
const pct = (v: number) => (100 * v).toFixed(1);
const out: Record<string, unknown> = { split };

if (split === 'explore') {
  // 1. gate, with RAW
  const gates: Gate[] = [];
  for (const theta of [0, 0.1, 0.2, 0.3, 0.4, 0.5])
    for (const marginDb of [null, 6, 10, 14, 18])
      for (const minRun of [1, 6, 8, 10])
        gates.push({ theta, marginDb, minRun });
  const gItems = sub(['noise', 'speech']);
  const gs = gates.map((g) => ({
    g,
    s: score(gItems, (r) => run(r, g, RAWC)),
  }));
  const base = gs[0].s;
  const ok = gs.filter(
    (x) =>
      x.s.missed.snr20 <= base.missed.snr20 + 0.05 &&
      x.s.missed.clean <= base.missed.clean + 0.03,
  );
  ok.sort((a, b) => {
    const d = a.s.falseVoiced - b.s.falseVoiced;
    if (Math.abs(d) > 0.002) return d;
    return (
      a.g.minRun - b.g.minRun ||
      (a.g.marginDb ?? 0) - (b.g.marginDb ?? 0) ||
      a.g.theta - b.g.theta
    );
  });
  const gate = ok[0].g;
  console.log(
    'gate grid (RAW smoother): theta marginDb minRun | false voiced % | missed % clean/30/20/10 dB',
  );
  for (const x of [...gs].sort((a, b) => a.s.falseVoiced - b.s.falseVoiced))
    console.log(
      `${x.g.theta} ${x.g.marginDb ?? 'off'} ${x.g.minRun} | ${pct(x.s.falseVoiced)} | ${pct(x.s.missed.clean)}/${pct(x.s.missed.snr30)}/${pct(x.s.missed.snr20)}/${pct(x.s.missed.snr10)}${x === ok[0] ? '  <- chosen' : ''}`,
    );
  out.gate = gate;
  out.gateTable = gs.map((x) => ({
    ...x.g,
    falseVoiced: x.s.falseVoiced,
    missed: x.s.missed,
  }));
  // 2. smoother, with the chosen gate
  const cs = candidates();
  const sc = cs.map((c) => ({ c, s: score(items, (r) => run(r, gate, c)) }));
  const raw = sc[0].s;
  for (const x of sc) x.s.added = added(x.s, raw);
  // amendment 4 of the pre-registration: off-reference episodes on clean speech at most RAW's + 1 a minute
  const pass = sc.filter(
    (x) =>
      x.s.added! <= 80 &&
      x.s.lag <= 150 &&
      x.s.glitch.clean <= raw.glitch.clean &&
      x.s.offRef.clean <= raw.offRef.clean + 1,
  );
  pass.sort((a, b) => {
    const d = a.s.jitter - b.s.jitter;
    if (Math.abs(d) > 0.5) return d;
    const g = a.s.glitch.clean - b.s.glitch.clean;
    if (g) return g;
    return FAMILY_ORDER.indexOf(a.c.family) - FAMILY_ORDER.indexOf(b.c.family);
  });
  const win = pass[0];
  console.log(
    '\nsmoother grid (chosen gate): candidate | jitter c | step/glide lag ms | added ms | glitch/min clean, 20 dB | pass',
  );
  for (const x of sc)
    console.log(
      `${x.c.label} | ${x.s.jitter.toFixed(1)} | ${x.s.stepLag}/${x.s.glideLag.toFixed(0)} | ${x.s.added!.toFixed(0)} | ${x.s.glitch.clean.toFixed(1)}, ${x.s.glitch.snr20.toFixed(1)} | ${pass.includes(x) ? 'pass' : ''}${x === win ? ' <- chosen' : ''}`,
    );
  // best of each family, for the results table
  const best: Record<string, unknown> = {};
  for (const fam of FAMILY_ORDER) {
    const f = pass.filter((x) => x.c.family === fam);
    const pick =
      f[0] ??
      sc
        .filter((x) => x.c.family === fam)
        .sort((a, b) => a.s.jitter - b.s.jitter)[0];
    best[fam] = {
      label: pick.c.label,
      passes: !!f[0],
      ...pick.s,
      perStep: undefined,
      perGlide: undefined,
    };
  }
  out.all = sc.map((x) => ({
    label: x.c.label,
    family: x.c.family,
    passes: pass.includes(x),
    ...x.s,
    perStep: undefined,
    perGlide: undefined,
  }));
  const cur = score(items, runCurrent);
  out.current = {
    ...cur,
    added: added(cur, raw),
    perStep: undefined,
    perGlide: undefined,
  };
  out.bestPerFamily = best;
  out.winner = win.c.label;
  out.winnerScores = { ...win.s, perStep: undefined, perGlide: undefined };
  console.log('\nchosen gate', JSON.stringify(gate), 'smoother', win.c.label);
  console.log('current', JSON.stringify(out.current));
} else {
  // confirm: the frozen pipeline (the app's SETTINGS), RAW with the same gate, the frozen smoother without a gate, and CURRENT
  const fz = JSON.parse(readFileSync(frozenPath, 'utf8'));
  const gate: Gate = fz.gate;
  const app: Cand = {
    family: 'frozen',
    label: 'frozen (app SETTINGS)',
    medianN: fz.medianN,
    smoother: () => new OneEuro(fz.oneEuro.minCutoff, fz.oneEuro.beta),
  };
  const rows: [string, Scores][] = [
    ['RAW, frozen gate', score(items, (r) => run(r, gate, RAWC))],
    ['frozen gate + smoother', score(items, (r) => run(r, gate, app))],
    ['no gate, RAW', score(items, (r) => run(r, NO_GATE, RAWC))],
    ['no gate, frozen smoother', score(items, (r) => run(r, NO_GATE, app))],
    ['CURRENT', score(items, runCurrent)],
  ];
  const raw = rows[0][1];
  for (const [, s] of rows) s.added = added(s, raw);
  for (const [n, s] of rows)
    out[n] = { ...s, perStep: undefined, perGlide: undefined };
  // the app's own defaults must be the frozen ones
  const appDefault = score(items, (r) => {
    const cls = new Classifier();
    for (let i = 0; i < r.f.length; i++) cls.push(r.f[i], r.vp[i], r.db[i]);
    return {
      y: cls.frames.map((f) => (f.st === 'ok' ? f.f : 0)),
      redraws: 0,
      fills: 0,
    };
  });
  out.appDefaultEqualsFrozen =
    JSON.stringify(appDefault.missed) === JSON.stringify(rows[1][1].missed) &&
    appDefault.jitter === rows[1][1].jitter;
  for (const [n, s] of rows)
    console.log(
      `${n} | jitter ${s.jitter.toFixed(1)} c (ref ${s.jitterRef.toFixed(1)}) | lag ${s.stepLag}/${s.glideLag.toFixed(0)} ms | added ${s.added!.toFixed(0)} | false voiced ${pct(s.falseVoiced)} % | missed ${pct(s.missed.clean)}/${pct(s.missed.snr30)}/${pct(s.missed.snr20)}/${pct(s.missed.snr10)} % | glitch ${s.glitch.clean.toFixed(1)}/${s.glitch.snr20.toFixed(1)} /min | offref ${s.offRef.clean.toFixed(1)} | rms ${s.rmsCents.clean.toFixed(0)} c | redraws ${s.redraws.toFixed(1)}/min`,
    );
  console.log('app default = frozen:', out.appDefaultEqualsFrozen);
}
writeFileSync(`${work}/results_${split}.json`, JSON.stringify(out, null, 1));
