// Live pitch: the classifier (flags, octave jumps, range) on frame sequences, and the stream on synthetic voices with the real dsp WASM.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadDsp, type Dsp } from './dsp';
import { CANDIDATE, Classifier, FLOOR_HZ, HOP_S, HOLD_OCT, PitchStream, ROUND2, SETTINGS, reading, st, type Frame, type Settings } from './livepitch';

const run = (fs: number[], settings = {}) => {
  const c = new Classifier(settings);
  const rev = fs.map((f) => c.push(f));
  return { c, rev, states: c.frames.map((x) => x.st) };
};
const steady = (f: number, n: number) => Array<number>(n).fill(f);
const cents = (a: number, b: number) => 1200 * Math.log2(a / b);
const sd = (v: number[]) => {
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
};

describe('Classifier', () => {
  it('counts a steady voice and marks silence as a gap', () => {
    const { states } = run([...steady(190, 10), ...steady(0, 10), ...steady(191, 10)]);
    expect(states.slice(0, 10)).toEqual(Array(10).fill('ok'));
    expect(states.slice(10, 20)).toEqual(Array(10).fill('gap'));
    expect(states.slice(20)).toEqual(Array(10).fill('ok'));
  });
  // The owner's "glitches out and realigns during speech" (2026-12-21): the classifier before this fix flagged any reading over
  // 4 semitones from the recent level (kept across pauses up to 400 ms), drew it as unsure dots, and 50 ms later turned those frames
  // into counted ones, redrawing the trace backwards. Speech does this at almost every new phrase.
  it('shows a new syllable that starts 5 semitones away after a short pause at once, and never changes a frame it has shown', () => {
    const fs = [...steady(190, 20), ...steady(0, 10), ...steady(254, 20), ...steady(0, 6), ...steady(150, 20), 200, 205, 210, 215, 220];
    const c = new Classifier();
    const seen = new Map<number, string>();
    let changed = 0;
    for (const f of fs) {
      c.push(f);
      for (const fr of c.frames) {
        const key = `${fr.st}:${fr.f.toFixed(3)}`;
        const was = seen.get(fr.i);
        if (was !== undefined && !was.startsWith('gap') && was !== key) changed++;
        seen.set(fr.i, key);
      }
    }
    expect(changed).toBe(0);
    expect(c.frames.filter((f) => f.st === 'unsure' || f.st === 'oct')).toEqual([]);
    expect(c.frames.slice(30, 50).every((f) => f.st === 'ok')).toBe(true);
    expect(Math.abs(st(c.frames[49].f, 254))).toBeLessThan(0.3);
  });
  it('flags a single octave error, does not count it, and keeps the line where it was', () => {
    const { c, states } = run([...steady(190, 20), 95, ...steady(190, 5)]);
    expect(states[20]).toBe('oct');
    expect(states.slice(21)).toEqual(Array(5).fill('ok'));
    for (const f of c.frames.slice(21)) expect(Math.abs(st(f.f, 190))).toBeLessThan(0.1);
    const { states: up } = run([...steady(190, 20), 380, 190]);
    expect(up[20]).toBe('oct');
  });
  it('follows a real octave leap once it holds for HOLD_OCT frames', () => {
    const { c } = run([...steady(190, 20), ...steady(95, HOLD_OCT + 10)]);
    expect(c.frames.slice(20, 20 + HOLD_OCT).every((f) => f.st === 'oct')).toBe(true);
    const after = c.frames.slice(20 + HOLD_OCT);
    expect(after.every((f) => f.st === 'ok')).toBe(true);
    expect(Math.abs(st(after[after.length - 1].f, 95))).toBeLessThan(0.3);
  });
  // Review of round 1: the octave reference went with the smoother after a 50 ms gap, so an octave error on the first frame of a
  // phrase was drawn as counted and the true voice after it flagged as the octave error.
  // Review of round 1: the octave reference went with the smoother after a 50 ms gap, so an octave error on the first frame of a
  // phrase was drawn as counted and the true voice after it flagged as the octave error. Shipped in round 2: OCT_REF_S.
  it('an octave error at the start of a phrase after a short pause is flagged, and the true voice is counted', () => {
    // round 2's octave handling on its own (no gate: frames are shown at once)
    const fs = [...steady(190, 5), ...steady(0, 6), 380, ...steady(190, 6)];
    expect(run(fs, ROUND2).states.slice(11)).toEqual(['oct', ...Array(6).fill('ok')]);
    // the setting before round 2 (documents what it fixed)
    expect(run(fs, { ...ROUND2, octRefS: undefined, holdOct: 3 }).states.slice(11, 15)).toEqual(['ok', 'oct', 'oct', 'oct']);
    // after a pause longer than OCT_REF_S the reference is gone: a new phrase an octave away is counted at once
    expect(run([...steady(190, 5), ...steady(0, 50), ...steady(380, 5)], ROUND2).states.slice(55)).toEqual(Array(5).fill('ok'));
  });
  // Part A of docs/research/live-octave-ref-breath-floor-results.md (research option, not shipped): with octRefN the octave reference
  // is the median of the last N shown pitches, so a transient last reading before a pause does not flag the next syllable.
  it('octRefN: a transient last reading before a pause does not make the next syllable an octave error', () => {
    for (const tail of [[282], [282, 284]]) {
      const fs = [...steady(254, 25), ...tail, ...steady(0, 12), ...steady(150, 25)];
      expect(run(fs, { ...ROUND2, octRefN: 5 }).states.slice(-25)).toEqual(Array(25).fill('ok'));
      // round 2 (the last frame): flagged, as the e2e "speech-like syllables" test saw in some trials
      expect(run(fs, ROUND2).states.slice(-25).some((x) => x === 'oct')).toBe(true);
    }
    // an octave error at the start of the next phrase is still flagged
    expect(run([...steady(254, 25), 282, ...steady(0, 12), 127, 127, ...steady(254, 10)], { ...ROUND2, octRefN: 5 }).states.slice(38, 40)).toEqual(['oct', 'oct']);
    // after a pause longer than OCT_REF_S the old pitches are not part of the new phrase's reference (fails on the version scored in
    // part A: the new phrase an octave away was flagged from its second frame until HOLD_OCT frames made a leap)
    expect(run([...steady(190, 30), ...steady(0, 50), ...steady(380, 12)], { ...ROUND2, octRefN: 5 }).states.slice(80)).toEqual(Array(12).fill('ok'));
  });
  // Review of round 1: with 3 frames making a leap, a pYIN octave error of 40 ms or more was drawn as a real reading.
  it('a 70 ms octave error inside a steady voice is flagged throughout and never counted', () => {
    const r = run([...steady(190, 30), ...steady(95, 7), ...steady(190, 20)]);
    expect(r.states.slice(30, 37)).toEqual(Array(7).fill('oct'));
    expect(r.states.slice(37)).toEqual(Array(20).fill('ok'));
    expect(r.c.frames.filter((f) => f.st === 'ok').every((f) => f.f > 180)).toBe(true);
  });
  it('holdOct sets how many octave-like frames in a row make a real leap', () => {
    const fs = [...steady(150, 20), ...steady(300, 12)];
    const k = (h?: number) => run(fs, h === undefined ? {} : { holdOct: h }).states.slice(20).indexOf('ok');
    expect(k()).toBe(HOLD_OCT);
    expect(HOLD_OCT).toBe(8);
    expect(k(3)).toBe(3);
  });
  it('flags creak and the tracker floor', () => {
    const { states } = run([...steady(190, 10), FLOOR_HZ - 1, 190]);
    expect(states[10]).toBe('unsure');
  });
  it('a first frame has no level to compare with', () => {
    expect(run(steady(300, 8)).states).toEqual(Array(8).fill('ok'));
  });
});

// The registered candidate gate and smoother (CANDIDATE): built and tested, not shipped (it failed two registered confirm checks,
// docs/research/live-pitch-smoothing-results.md). These tests keep it working for the next round.
describe('Classifier with the candidate gate and smoother (not shipped)', () => {
  it('shows a voiced run only once it lasts 80 ms, then fills it in from its start; shorter blips stay gaps', () => {
    const blip = run([...steady(0, 20), ...steady(190, 5), ...steady(0, 20)], CANDIDATE);
    expect(blip.states.every((x) => x === 'gap')).toBe(true);
    const r = run([...steady(0, 20), ...steady(190, 12)], CANDIDATE);
    expect(r.rev[27]).toBe(20);
    expect(r.states.slice(20)).toEqual(Array(12).fill('ok'));
  });
  // Review of round 2: the candidate and the harness baseline inherited holdOct 8 and octRefS 0.4 from SETTINGS, so a rerun at HEAD
  // would not reproduce the round-1 candidate (they are pinned to round 1's octave handling).
  it('is pinned to round 1 octave handling: 3 frames make a leap, whatever SETTINGS holds', () => {
    expect(CANDIDATE.holdOct).toBe(3);
    expect(CANDIDATE.octRefS).toBeUndefined();
    const fs = [...steady(0, 20), ...steady(190, 30), ...steady(95, 7), ...steady(190, 20)];
    const c = new Classifier(CANDIDATE);
    fs.forEach((f) => c.push(f, f > 0 ? 0.9 : 0, f > 0 ? -20 : -60));
    expect(c.frames.slice(50, 57).filter((f) => f.st === 'oct').length).toBe(3);
  });
  it('gates frames less than 10 dB above the noise floor (the quietest unvoiced frame of the last 3 s), even if pYIN calls them voiced', () => {
    const c = new Classifier(CANDIDATE);
    for (let k = 0; k < 300; k++) c.push(k % 7 === 0 ? 150 + (k % 5) * 20 : 0, 0.3, -50 + (k % 3)); // noise, with "voiced" frames
    expect(c.frames.filter((f) => f.st !== 'gap')).toEqual([]);
    expect(c.floorDb).toBe(-50);
    for (let k = 0; k < 600; k++) c.push(190, 0.9, -25); // a voice, held 6 s: the floor stays where the quiet was
    expect(c.frames.slice(300).filter((f) => f.st === 'ok').length).toBe(600);
  });
  // Round 2 (docs/research/prereg-live-pitch-smoothing-2.md): the floor expired its old entries on every frame, so in a voice held
  // longer than the window it rose to the last unvoiced frame before the voice (a breath onset, nearly as loud) and the gate closed.
  it('keeps the noise floor through a held note longer than its window, even after a loud breath onset', () => {
    const c = new Classifier(CANDIDATE);
    for (let k = 0; k < 100; k++) c.push(0, 0, -50); // a quiet room
    c.push(0, 0, -30); // the breath just before the voice
    c.push(0, 0, -29);
    for (let k = 0; k < 500; k++) c.push(190, 0.9, -25); // a note held 5 s, 5 dB over the breath
    expect(c.floorDb).toBe(-50);
    expect(c.frames.slice(102).filter((f) => f.st === 'ok').length).toBe(500);
  });
  it('with floorS and floorRun: a sudden steady noise raises the floor within about a second; a 1-frame dropout inside a voice does not', () => {
    const s = { ...CANDIDATE, floorS: 1, floorRun: 5 };
    const c = new Classifier(s);
    for (let k = 0; k < 300; k++) c.push(0, 0, -60); // a quiet room
    // a noise starts: mostly unvoiced, every 10th frame called voiced at a random pitch
    for (let k = 0; k < 150; k++) c.push(k % 10 === 0 ? 120 + (k % 9) * 15 : 0, 0.2, -35);
    expect(c.floorDb).toBe(-35);
    expect(c.frames.slice(300 + 110).filter((f) => f.st !== 'gap')).toEqual([]);
    const slow = new Classifier(CANDIDATE); // the 3 s floor still shows that noise after 1 s
    for (let k = 0; k < 300; k++) slow.push(0, 0, -60);
    for (let k = 0; k < 150; k++) slow.push(k % 10 === 0 ? 120 + (k % 9) * 15 : 0, 0.2, -35);
    expect(slow.floorDb).toBe(-60);
    const v = new Classifier(s);
    for (let k = 0; k < 100; k++) v.push(0, 0, -50);
    for (let k = 0; k < 400; k++) v.push(k % 50 === 25 ? 0 : 190, 0.9, -25); // a held voice with a dropout every 0.5 s
    expect(v.floorDb).toBe(-50);
    expect(v.frames.slice(100).filter((f) => f.st === 'ok').length).toBeGreaterThan(380);
  });
  // Round 3 addendum (docs/research/live-octave-ref-breath-floor-results.md): before the first unvoiced run there is no noise floor,
  // so a room's noise that the tracker calls voiced from the first frame was drawn (12-14 frames in 3 of 120 e2e runs).
  it('floorFirst: nothing is shown before the noise floor exists; after the first unvoiced run the gate works as before', () => {
    const s = { ...CANDIDATE, floorS: 1, floorRun: 5, seed: true };
    // a room's noise called voiced for its first 14 frames, then mostly unvoiced with a few voiced frames, then a voice
    const push = (c: Classifier) => {
      for (let k = 0; k < 14; k++) c.push(170 + k, 0.6, -40);
      for (let k = 0; k < 100; k++) c.push(k % 10 === 0 ? 170 : 0, 0.3, -40);
      for (let k = 0; k < 50; k++) c.push(190, 0.9, -20);
    };
    const without = new Classifier(s);
    push(without);
    expect(without.frames.slice(0, 14).filter((f) => f.st !== 'gap').length).toBe(14); // the burst (the fault)
    const held = new Classifier({ ...s, floorFirst: true });
    push(held);
    expect(held.frames.slice(0, 114).filter((f) => f.st !== 'gap')).toEqual([]);
    expect(held.floorDb).toBe(-40);
    expect(held.frames.slice(114).filter((f) => f.st === 'ok').length).toBe(50);
  });
  // Amendment of 2026-12-22 (docs/research/prereg-live-pitch-round4.md): without a limit, a voice that never pauses was never drawn.
  it('floorWaitS: with no floor after 1 s voiced frames pass, for as long as the voice holds; once a floor forms the gate works as before', () => {
    const s = { ...CANDIDATE, floorS: 1, floorRun: 5, seed: true, floorFirst: true };
    const hold = (c: Classifier) => {
      for (let k = 0; k < 3000; k++) c.push(190, 0.9, -20);
    };
    const noLimit = new Classifier(s);
    hold(noLimit);
    expect(noLimit.frames.filter((f) => f.st !== 'gap')).toEqual([]); // the fault: 30 s of voice, nothing drawn
    const v = new Classifier({ ...s, floorWaitS: 1 });
    hold(v);
    expect(v.floorDb).toBeNull(); // no fallback value
    expect(v.frames.slice(0, 100).filter((f) => f.st !== 'gap')).toEqual([]);
    expect(v.frames.slice(100).every((f) => f.st === 'ok')).toBe(true);
    // a pause gives a floor: from then on quiet voiced frames are rejected, the voice is drawn
    for (let k = 0; k < 10; k++) v.push(0, 0, -60);
    for (let k = 0; k < 20; k++) v.push(190, 0.9, -55);
    for (let k = 0; k < 20; k++) v.push(190, 0.9, -20);
    expect(v.floorDb).toBe(-60);
    expect(v.frames.slice(3000, 3030).filter((f) => f.st !== 'gap')).toEqual([]);
    expect(v.frames.slice(3030).every((f) => f.st === 'ok')).toBe(true);
  });
  it('seeded: a run that starts with a stray reading is shown from the median of its start, not dragged from the stray value', () => {
    const fs = [...steady(0, 20), 300, 290, ...steady(200, 30)]; // the first two readings 7 st high, then the voice
    const plain = new Classifier({ ...CANDIDATE, seed: false });
    const seeded = new Classifier({ ...CANDIDATE, seed: true });
    fs.forEach((f) => (plain.push(f), seeded.push(f)));
    const off = (c: Classifier) => Math.max(...c.frames.slice(20).filter((f) => f.st === 'ok').map((f) => Math.abs(st(f.f, 200))));
    expect(off(plain)).toBeGreaterThan(2);
    expect(off(seeded)).toBeLessThan(0.5);
  });
  // Round 5 (docs/research/prereg-live-pitch-round5.md): a phrase whose first readings are an octave off.
  describe('seedCheck: the octave of a run is checked before it starts', () => {
    const base = { ...SETTINGS, seedCheck: undefined };
    const checked = { ...SETTINGS, seedCheck: { refS: 3, leapRun: 12 } };
    const states = (settings: Partial<Settings>, fs: number[], from: number) => {
      const c = new Classifier(settings);
      const at: number[] = []; // the frame that was newest when each was first drawn
      fs.forEach((f, i) => {
        const r = c.push(f, f > 0 ? 0.9 : 0, f > 0 ? -20 : -60);
        for (let k = r ?? i; k <= i; k++) if (c.frames[k].st !== 'gap') at[k] ??= i;
      });
      return { fr: c.frames.slice(from), at: at.slice(from).map((x) => x - from) };
    };
    const count = (fr: Frame[], hz: number) => fr.filter((f) => f.st === 'ok' && Math.abs(st(f.f, hz)) < 1.5).length;
    const phrase = [...steady(0, 20), ...steady(200, 40)];
    it.each([5, 8, 11])('%i readings an octave off at the start, then the voice: never drawn at the wrong octave, the voice not flagged', (n) => {
      for (const wrong of [100, 400])
        for (const pause of [20, 100]) {
          const fs = [...phrase, ...steady(0, pause), ...steady(wrong, n), ...steady(200, 30)];
          const from = 60 + pause;
          const old = states(base, fs, from).fr;
          expect(count(old, wrong)).toBeGreaterThanOrEqual(8); // the fault
          expect(old.filter((f) => f.st === 'oct').length).toBe(8);
          const now = states(checked, fs, from).fr;
          expect(now.map((f) => f.st)).toEqual(Array(n + 30).fill('ok'));
          expect(count(now, 200)).toBe(n + 30);
        }
    });
    it('a real octave leap at the start of a phrase is drawn from its first frame, once 12 readings agree', () => {
      for (const to of [100, 400]) {
        const { fr, at } = states(checked, [...phrase, ...steady(0, 20), ...steady(to, 30)], 80);
        expect(count(fr, to)).toBe(30);
        expect(at[0]).toBe(11);
        expect(states(base, [...phrase, ...steady(0, 20), ...steady(to, 30)], 80).at[0]).toBe(7);
      }
    });
    it('a phrase that starts anywhere else is as before, frame for frame', () => {
      for (const to of [150, 200, 254, 300]) {
        const fs = [...phrase, ...steady(0, 20), ...steady(to, 30)];
        expect(states(checked, fs, 0)).toEqual(states(base, fs, 0));
      }
    });
    it('without a reference (the first phrase) a split run waits for 5 readings that agree', () => {
      const { fr, at } = states(checked, [...steady(0, 20), ...steady(100, 5), ...steady(200, 30)], 20);
      expect(count(fr, 200)).toBe(35);
      expect(at[0]).toBe(9);
    });
    it('readings that never settle are held back for 20 frames at most', () => {
      const { fr, at } = states(checked, [...phrase, ...steady(0, 20), ...Array.from({ length: 40 }, (_, k) => (k % 2 ? 100 : 400))], 80);
      expect(fr.some((f) => f.st !== 'gap')).toBe(true);
      expect(at[0]).toBeLessThanOrEqual(19);
    });
  });
  it('smooths a wobbling steady voice and still follows a step within about 60 ms', () => {
    let seed = 3;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
    const raw = Array.from({ length: 300 }, () => 190 * 2 ** ((25 * (rnd() + rnd() + rnd())) / 1200));
    const c = new Classifier(CANDIDATE);
    raw.forEach((f) => c.push(f));
    const shown = c.frames.slice(20).map((f) => f.f);
    const rawSd = sd(raw.slice(20).map((f) => cents(f, 190)));
    expect(sd(shown.map((f) => cents(f, 190)))).toBeLessThan(0.6 * rawSd);
    const s = new Classifier(CANDIDATE);
    [...steady(190, 50), ...steady(254, 30)].forEach((f) => s.push(f));
    const k = s.frames.slice(50).findIndex((f) => st(f.f, 190) >= 0.9 * st(254, 190));
    expect(k).toBeGreaterThanOrEqual(0);
    expect(k * 10).toBeLessThanOrEqual(60);
  });
});

describe('reading', () => {
  const fr = (fs: number[]): Frame[] => run(fs).c.frames;
  it('shows the median of the newest counted frames and reports a voiced input', () => {
    const r = reading(fr(steady(190, 10)));
    expect(r.hz).toBeCloseTo(190, 5);
    expect(r.voiced).toBe(true);
  });
  it('shows no number while the newest frame is flagged', () => {
    const r = reading(fr([...steady(190, 10), 95]));
    expect(r.hz).toBeNull();
    expect(r.unsure).toBe(true);
    expect(r.voiced).toBe(true);
  });
  it('reports silence after 300 ms of gaps and counts the quiet time', () => {
    const r = reading(fr([...steady(190, 10), ...steady(0, 320 / 10)]));
    expect(r.voiced).toBe(false);
    expect(r.quietS).toBeCloseTo(0.32, 5);
    expect(reading([]).quietS).toBe(Infinity);
  });
});

// A harmonic voice with a given F0 track (Hz per 10 ms, 0 = silence) at `rate`.
function voice(f0: number[], rate: number, noise = 0, wobbleCents = 0): Float32Array {
  const n = Math.round(f0.length * HOP_S * rate);
  const x = new Float32Array(n);
  let ph = 0;
  let seed = 1;
  let w = 0;
  const a = Math.exp((-2 * Math.PI * 20) / rate); // wobble: noise low-passed at 20 Hz, scaled to about `wobbleCents` SD
  const wScale = wobbleCents / Math.sqrt((1 - a) / (1 + a)) / Math.sqrt(1 / 3);
  for (let i = 0; i < n; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    w = a * w + (1 - a) * ((seed / 2 ** 32) * 2 - 1);
    const f = f0[Math.min(f0.length - 1, Math.floor(i / rate / HOP_S))] * 2 ** ((wScale * w) / 1200);
    ph += (2 * Math.PI * f) / rate;
    let v = 0;
    if (f > 0) for (let k = 1; k <= 8; k++) v += Math.sin(k * ph) / k;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    x[i] = 0.12 * v + noise * ((seed / 2 ** 32) * 2 - 1);
  }
  return x;
}
// Background noise: white, pink (Kellet's filter) or brown, `seconds` long, at RMS `level`.
function noise(kind: 'white' | 'pink' | 'brown', seconds: number, rate: number, level: number, first = 11): Float32Array {
  const n = Math.round(seconds * rate);
  const x = new Float32Array(n);
  let seed = first;
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    br = 0;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const w = (seed / 2 ** 32) * 2 - 1;
    if (kind === 'white') x[i] = w;
    else if (kind === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      x[i] = b0 + b1 + b2 + w * 0.1848;
    } else x[i] = br = 0.995 * br + 0.05 * w;
  }
  const r = Math.sqrt(x.reduce((a, v) => a + v * v, 0) / n);
  return x.map((v) => (v * level) / r);
}
let dsp: Dsp;
beforeAll(async () => {
  const b = readFileSync(resolve(process.cwd(), 'public/data/dsp.wasm'));
  dsp = await loadDsp(b);
});
const feed = (x: Float32Array, rate: number, block = 128, settings = {}) => {
  const s = new PitchStream((p, r) => dsp.f0TrackVp(p, r), rate, settings);
  for (let i = 0; i < x.length; i += block) s.push(x.subarray(i, i + block));
  return s;
};

describe('PitchStream on synthetic voices (real dsp WASM)', () => {
  it.each([16000, 44100, 48000])('tracks a steady 190 Hz voice at %i Hz', (rate) => {
    const s = feed(voice(steady(190, 150), rate), rate, 128, ROUND2); // the tracker and round 2's classifier (no gate)
    const ok = s.cls.frames.filter((f) => f.st === 'ok');
    expect(ok.length).toBeGreaterThan(100);
    for (const f of ok.slice(5)) expect(Math.abs(f.f - 190)).toBeLessThan(3);
    // the first frames after the start may be flagged; none of the later ones is
    expect(s.cls.frames.slice(10, 100).every((f) => f.st === 'ok')).toBe(true);
  });
  it('follows a slide and keeps counting it (no false jumps)', () => {
    const f0 = Array.from({ length: 200 }, (_, i) => 150 * 2 ** (i / 200)); // one octave in 2 s
    const s = feed(voice(f0, 48000), 48000, 128, ROUND2);
    const bad = s.cls.frames.slice(10, 180).filter((f) => f.st !== 'ok');
    expect(bad.length).toBeLessThanOrEqual(2);
  });
  it('emits the same frame numbers once, in order, whatever the block size', () => {
    const x = voice(steady(200, 100), 48000);
    for (const b of [64, 128, 480, 4800]) {
      const s = feed(x, 48000, b);
      s.cls.frames.forEach((f, k) => expect(f.i).toBe(k));
      expect(s.cls.frames.length).toBeGreaterThan(90);
    }
  });
  it('marks silence and noise as gaps, not pitch', () => {
    const silent = feed(new Float32Array(48000), 48000);
    expect(silent.cls.frames.every((f) => f.st === 'gap')).toBe(true);
    // background noise of three colours, 10 s each: round 2's settings show what the tracker calls voiced (a little); the
    // candidate gate shows nothing
    for (const kind of ['white', 'pink', 'brown'] as const) {
      const x = noise(kind, 10, 48000, 0.05);
      const s = feed(x, 48000, 128, ROUND2);
      expect(s.cls.frames.filter((f) => f.st === 'ok').length / s.cls.frames.length, kind).toBeLessThan(0.2);
      const g = feed(x, 48000, 128, CANDIDATE);
      expect(g.cls.frames.filter((f) => f.st !== 'gap').length, kind).toBe(0);
    }
  });
  // Round 4 (docs/research/live-pitch-round4-results.md): the shipped settings are the confirmed candidate P10.
  // The one addition is the cap on the wait for the floor (the pre-registration's amendment of 2026-12-22), which is not in the frozen file.
  it('shipped settings are round 4\'s frozen candidate (bench/livepitch/frozen4.json) plus the 1 s cap on the wait for the floor', () => {
    const spec = JSON.parse(readFileSync(resolve(process.cwd(), '../bench/livepitch/frozen4.json'), 'utf8')).candidate.spec;
    const { oneEuro, ...rest } = spec;
    const { smoother, floorWaitS, ...ours } = SETTINGS;
    expect(floorWaitS).toBe(1);
    expect({ ...ours, octRefN: ours.octRefN ?? 1 }).toEqual(rest);
    const sm = smoother() as unknown as { minCutoff: number; beta: number };
    expect({ minCutoff: sm.minCutoff, beta: sm.beta }).toEqual(oneEuro);
  });
  it('shipped: synthetic white, pink and brown noise (3 seeds, RMS 0.003, 0.01 and 0.05, 10 s each) draws nothing in Node', () => {
    const rate = 48000;
    let before = 0;
    for (const kind of ['white', 'pink', 'brown'] as const)
      for (const seed of [11, 12, 13])
        for (const level of [0.003, 0.01, 0.05]) {
          const x = noise(kind, 10, rate, level, seed);
          expect(feed(x, rate).cls.frames.filter((f) => f.st !== 'gap').length, `${kind} ${seed} ${level}`).toBe(0);
          if (level === 0.05) before += feed(x, rate, 128, ROUND2).cls.frames.filter((f) => f.st !== 'gap').length;
        }
    expect(before).toBeGreaterThan(0); // round 2's settings drew some of it
  }, 180_000);
  it('shipped: a voice over pink noise is drawn, and nothing of the noise before it', () => {
    const rate = 48000;
    const bg = noise('pink', 4, rate, 0.01);
    const v = voice([...steady(0, 200), ...steady(190, 200)], rate);
    const s = feed(bg.map((b, i) => b + v[i]), rate);
    expect(s.cls.frames.slice(0, 196).filter((f) => f.st !== 'gap').length).toBe(0);
    const ok = s.cls.frames.slice(215, 400).filter((f) => f.st === 'ok');
    expect(ok.length).toBeGreaterThan(175);
    for (const f of ok) expect(Math.abs(cents(f.f, 190))).toBeLessThan(20);
  });
  it.each([120, 200, 220])('shipped: a %i Hz voice already sounding when the microphone opens is drawn from 1 s on, over a 30 s hold', (f0) => {
    const rate = 48000;
    const fr = feed(voice(steady(f0, 3000), rate, 0.001, 20), rate).cls.frames;
    expect(fr.slice(0, 100).filter((f) => f.st !== 'gap')).toEqual([]);
    const rest = fr.slice(110);
    expect(rest.length).toBeGreaterThan(2850);
    expect(rest.filter((f) => f.st === 'ok' && Math.abs(cents(f.f, f0)) < 100).length / rest.length).toBeGreaterThan(0.95);
  }, 60_000);
  it.each([100, 120, 180])('shipped: syllables over a steady %i Hz hum (-60, -50 and -40 dBFS) are drawn', (hum) => {
    const rate = 48000;
    const f0 = [...steady(0, 50), ...Array.from({ length: 24 }, (_, k) => [...steady([190, 254, 150, 220][k % 4], 25), ...steady(0, 12)]).flat()];
    const v = voice(f0, rate);
    const h = v.map((_, i) => [1, 2, 3].reduce((a, k) => a + Math.sin((2 * Math.PI * hum * k * i) / rate) / k, 0));
    const r = Math.sqrt(h.reduce((a, x) => a + x * x, 0) / h.length);
    for (const db of [-60, -50, -40]) {
      const bg = noise('white', v.length / rate, rate, 10 ** ((db - 20) / 20));
      const fr = feed(v.map((x, i) => x + (h[i] * 10 ** (db / 20)) / r + bg[i]), rate).cls.frames;
      for (let k = 2; k < 24; k++) {
        const a = 50 + 37 * k; // the first syllable after the cap starts at 1.24 s
        const good = fr.slice(a, a + 25).filter((f) => f.st === 'ok' && Math.abs(cents(f.f, f0[a])) < 100);
        expect(good.length, `${db} dBFS, syllable ${k}`).toBeGreaterThanOrEqual(13);
      }
    }
  }, 60_000);
  it('candidate gate: shows a voice over steady background noise, and nothing of the noise before it', () => {
    const rate = 48000;
    const bg = noise('pink', 4, rate, 0.01);
    const v = voice([...steady(0, 200), ...steady(190, 200)], rate);
    const s = feed(bg.map((b, i) => b + v[i]), rate, 128, CANDIDATE);
    expect(s.cls.frames.slice(0, 196).filter((f) => f.st !== "gap").length).toBe(0); // frame 197 on hears the voice (25 ms window)
    expect(s.cls.frames.slice(215, 400).filter((f) => f.st === 'ok').length).toBeGreaterThan(175);
  });
  it('candidate smoother: the shown pitch of a wobbling voice varies less than the raw tracker', () => {
    const rate = 48000;
    const raw: number[] = [];
    const s = new PitchStream((p, r) => dsp.f0TrackVp(p, r), rate, CANDIDATE, (f) => raw.push(f));
    const x = voice(steady(190, 300), rate, 0, 20);
    for (let i = 0; i < x.length; i += 128) s.push(x.subarray(i, i + 128));
    const shown = s.cls.frames.slice(20, 280).filter((f) => f.st === 'ok').map((f) => cents(f.f, 190));
    const rawC = raw.slice(20, 280).filter((f) => f > 0).map((f) => cents(f, 190));
    expect(shown.length).toBeGreaterThan(250);
    expect(sd(shown)).toBeLessThan(0.75 * sd(rawC));
  });
  it('finds the voice again after a pause', () => {
    const f0 = [...steady(180, 60), ...steady(0, 80), ...steady(180, 60)];
    const s = feed(voice(f0, 48000), 48000);
    const fr = s.cls.frames;
    expect(fr.slice(70, 130).filter((f) => f.st === 'gap').length).toBeGreaterThan(40);
    expect(fr.slice(150, 190).filter((f) => f.st === 'ok').length).toBeGreaterThan(25);
  });
});

describe('live latency (Node, real dsp WASM)', () => {
  it('a reading is ready within about 100 ms of the sound, and one update costs a few ms', () => {
    const rate = 48000;
    const x = voice(Array.from({ length: 400 }, (_, i) => 150 + 40 * Math.sin(i / 60)), rate); // 4 s of a moving voice
    const s = new PitchStream((p, r) => dsp.f0TrackVp(p, r), rate);
    const cost: number[] = [];
    const age: number[] = [];
    for (let i = 0; i < x.length; i += 128) {
      const t = performance.now();
      const u = s.push(x.subarray(i, i + 128));
      if (u) {
        cost.push(performance.now() - t);
        // the newest frame is centred at its number times 10 ms; the audio heard so far ends at (i + 128) / rate
        age.push(((i + 128) / rate - u.frames[u.frames.length - 1].i * HOP_S) * 1000);
      }
    }
    const q = (v: number[], p: number) => [...v].sort((a, b) => a - b)[Math.floor(v.length * p)];
    console.log(
      `live latency (Node, 128-sample blocks at 48 kHz): ${cost.length} updates; one update median ${q(cost, 0.5).toFixed(2)} ms, p95 ${q(cost, 0.95).toFixed(2)} ms, max ${Math.max(...cost).toFixed(2)} ms; age of the newest frame when it is ready (sound to reading, before display): median ${q(age, 0.5).toFixed(0)} ms, p95 ${q(age, 0.95).toFixed(0)} ms, max ${Math.max(...age).toFixed(0)} ms`,
    );
    expect(q(cost, 0.95)).toBeLessThan(25);
    expect(q(age, 0.95)).toBeLessThan(110);
  });
});
