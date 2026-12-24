// The whole measurement pipeline on the synthetic fixture (tests/fixtures/make_fixture.py): real WASM, real aligner.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  analyzeRecording,
  analyzeTake,
  createEngines,
  extractIntervals,
  parseGraph,
  type Engines,
} from './analysis';
import { parseWav } from './audio';
import type { M3Model } from './m3';
import { perceptionView } from './perception';
import { whisper } from './testkit';

const data = (f: string) => resolve(process.cwd(), 'public/data', f);
const fixture = resolve(process.cwd(), 'tests/fixtures/fixture.wav');
let eng: Engines;
let rec: { samples: Float32Array; rate: number };

beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => new Response(readFileSync(u)));
  eng = await createEngines({
    dsp: data('dsp.wasm'),
    alignWasm: data('align.wasm'),
    alignModel: data('align.bin'),
    graphs: { rainbow: data('rainbow.graph') },
  });
  const b = readFileSync(fixture);
  rec = parseWav(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer,
  )!;
});

describe('pipeline on the fixture', () => {
  it('reads the fixture', () => {
    expect(rec.rate).toBe(16000);
    expect(rec.samples.length / 16000).toBeGreaterThan(40);
  });

  it('measures pitch and resonance with uncertainty, and the passage is found', () => {
    const r = analyzeRecording(eng, rec.samples, rec.rate);
    console.log(
      'fixture result',
      JSON.stringify({ cues: r.cues, passage: r.passage }),
    );
    expect(r.passage.wordsFound / r.passage.wordsInScript).toBeGreaterThan(0.9);
    expect(r.passage.wordsFound).toBeLessThanOrEqual(r.passage.wordsInScript);
    expect(r.cues.f0MedianCi![0]).toBeLessThan(r.cues.f0MedianHz);
    expect(r.cues.f0MedianCi![1]).toBeGreaterThan(r.cues.f0MedianHz);
    expect(r.cues.vowelTokens).toBeGreaterThan(20);
    expect(r.cues.f0MedianHz).toBeGreaterThan(80);
    expect(r.cues.f0MedianHz).toBeLessThan(300);
    expect(r.cues.scaleCi[0]).toBeLessThanOrEqual(r.cues.scale);
    expect(r.cues.scaleCi[1]).toBeGreaterThanOrEqual(r.cues.scale);
    expect(r.cues.scale).toBeGreaterThan(0.7);
    expect(r.cues.scale).toBeLessThan(1.5);
    expect(r.checks.thresholds.provisional).toBe(true);
    expect(r.checks.findings.find((f) => f.id === 'gate')?.status).toBe('pass');
  });

  it('stores weight and CPPS with units, usable counts and method names', () => {
    const r = analyzeRecording(eng, rec.samples, rec.rate);
    const v = r.voice;
    for (const m of [
      v.weight.h1h2Star,
      v.weight.h2h4Star,
      v.weight.h1a3Star,
      v.cpps.vowels,
    ]) {
      expect(m.suppressed).toBeNull();
      expect(Number.isFinite(m.value)).toBe(true);
      expect(m.unit).toBe('dB');
      expect(m.tier).toBe('measured');
    }
    expect(v.weight.h1h2Star.usable).toBeGreaterThan(100);
    expect(v.cpps.vowels.usable).toBeGreaterThan(1000);
    expect(v.cpps.fit).toBe('robust');
    expect(v.conditions.f0MedianHz).toBeCloseTo(r.cues.f0MedianHz, 0);
    // the result is plain JSON: it survives the worker boundary, IndexedDB and the export file as it is
    expect(JSON.parse(JSON.stringify(r.voice))).toEqual(r.voice);
  });

  it('resamples a 48 kHz copy and still measures about the same', () => {
    const up = eng.dsp.resample(rec.samples, 16000, 48000);
    expect(up.length).toBe(rec.samples.length * 3);
    const a = analyzeRecording(eng, rec.samples, 16000);
    const b = analyzeRecording(eng, up, 48000);
    expect(Math.abs(b.cues.f0MedianHz - a.cues.f0MedianHz)).toBeLessThan(3);
    expect(Math.abs(b.cues.scale - a.cues.scale)).toBeLessThan(0.03);
  });

  it('a recording of only noise is refused with a plain error', () => {
    const noise = new Float32Array(16000 * 40).map(
      (_, i) => 0.001 * Math.sin(i * 12.9898),
    );
    expect(() => analyzeRecording(eng, noise, 16000)).toThrow();
  });
});

/** Mains hum: four harmonics of `mains` Hz, relative amplitudes 1, .7, .5, .35, total rms `db` dBFS, fixed phases. */
function addHum(x: Float32Array, rate: number, mains: number, db: number) {
  const shape = [1, 0.7, 0.5, 0.35];
  const scale =
    10 ** (db / 20) / Math.sqrt(shape.reduce((a, v) => a + (v * v) / 2, 0));
  const y = new Float32Array(x);
  for (let i = 0; i < y.length; i++) {
    let h = 0;
    for (let k = 0; k < 4; k++)
      h +=
        shape[k] *
        Math.sin(2 * Math.PI * mains * (k + 1) * (i / rate) + 0.9 * k);
    y[i] += scale * h;
  }
  return y;
}

describe('mains hum', () => {
  it('a 60 Hz hum in the fixture is found, flagged in plain words, and does not move the pitch', () => {
    const clean = analyzeRecording(eng, rec.samples, rec.rate);
    expect(clean.checks.findings.find((f) => f.id === 'hum')?.status).toBe(
      'pass',
    );
    expect(clean.flags.some((f) => f.id === 'hum')).toBe(false);
    const hum = analyzeRecording(
      eng,
      addHum(rec.samples, rec.rate, 60, -50),
      rec.rate,
    );
    const f = hum.checks.findings.find((f) => f.id === 'hum');
    expect(f?.status).toBe('suspect');
    expect(f?.value).toBe(60);
    const flag = hum.flags.find((f) => f.id === 'hum');
    expect(flag?.title).toBe('There is a steady hum in the background.');
    expect(flag?.fix).toBe('Unplug nearby chargers or move away from them.');
    expect(Math.abs(hum.cues.f0MedianHz - clean.cues.f0MedianHz)).toBeLessThan(
      3,
    );
    expect(hum.passage.creakFrac).toBeLessThan(0.1); // hum in pauses is not creak
  });

  it('the sound check take (quiet, aaah, quiet) with a 50 Hz hum is flagged, without it is not', () => {
    const rate = 16000;
    const take = new Float32Array(rate * 9);
    let seed = 1;
    const noise = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 2 ** 32 - 0.5) * 0.0006;
    };
    for (let i = 0; i < take.length; i++) {
      const t = i / rate;
      take[i] = noise();
      if (t >= 3 && t < 6)
        for (let k = 1; k <= 10; k++)
          take[i] += (0.1 / k) * Math.sin(2 * Math.PI * 140 * k * t);
    }
    const quiet = eng.dsp.check(take, rate);
    expect(quiet.findings.find((f) => f.id === 'hum')?.status).toBe('pass');
    const hum = eng.dsp.check(addHum(take, rate, 50, -55), rate);
    const f = hum.findings.find((f) => f.id === 'hum');
    expect(f?.status).toBe('suspect');
    expect(f?.value).toBe(50);
  });
});

describe('interval extraction', () => {
  const graph = parseGraph('36,11,23|16,36,11,23;10,3');
  it('keeps vowels with upper-case labels, silence as noise and counts garbage', () => {
    const segs = [
      {
        kind: 'sil',
        word: 0,
        variant: 0,
        phone: 0,
        start: 0,
        end: 0.5,
        conf: 1,
      },
      {
        kind: 'phone',
        word: 0,
        variant: 0,
        phone: 1,
        start: 0.5,
        end: 0.6,
        conf: 0.9,
      }, // 11 = eh
      {
        kind: 'phone',
        word: 0,
        variant: 0,
        phone: 2,
        start: 0.6,
        end: 0.7,
        conf: 0.8,
      }, // 23 = n
      {
        kind: 'garbage',
        word: 0,
        variant: 0,
        phone: 0,
        start: 0.7,
        end: 0.9,
        conf: 0,
      },
    ];
    const r = extractIntervals(segs, graph);
    expect(r.vowels).toEqual([{ label: 'EH', start: 0.5, end: 0.6 }]);
    expect(r.noise).toEqual([[0, 0.5]]);
    expect(r.speech).toHaveLength(2);
    expect(r.garbage).toBeCloseTo(0.2);
  });
});

// The outcome rule on the real pipeline (docs/design/bad-recordings.md): what each kind of bad take comes to. The variants are made
// from the synthetic fixture (white noise from a fixed generator, gain, truncation, reversal, a windowed-sinc low-pass).
describe('analyzeTake: what a take comes to', () => {
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const take = (x: Float32Array, rate = 16000) =>
    analyzeTake(eng, x, rate, 'rainbow');
  const lowpass = (x: Float32Array, fc: number, n = 255) => {
    const h = new Float32Array(n);
    const m = (n - 1) / 2;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const k = i - m;
      const w =
        0.42 -
        0.5 * Math.cos((2 * Math.PI * i) / (n - 1)) +
        0.08 * Math.cos((4 * Math.PI * i) / (n - 1));
      h[i] =
        (k === 0
          ? (2 * fc) / 16000
          : Math.sin(((2 * Math.PI * fc) / 16000) * k) / (Math.PI * k)) * w;
      sum += h[i];
    }
    const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) {
      let a = 0;
      for (let j = 0; j < n && i - j >= 0; j++) a += (h[j] / sum) * x[i - j];
      y[i] = a;
    }
    return y;
  };
  const reason = (t: ReturnType<typeof take>) =>
    t.fatal ? t.fatal.reason : 'saved';
  const excluded = (t: ReturnType<typeof take>) =>
    t.fatal ? null : t.result.quality!.excluded;

  it('the clean fixture is saved with nothing left out', () => {
    const t = take(rec.samples);
    expect(reason(t)).toBe('saved');
    expect(excluded(t)).toEqual({});
  });
  it('45 dB down: too quiet', () => {
    expect(reason(take(rec.samples.map((v) => v * 10 ** (-45 / 20))))).toBe(
      'quiet',
    );
  });
  it('white noise at about 3 dB over the voice: too noisy', () => {
    expect(reason(take(rec.samples.map((v) => v + 0.05 * rnd())))).toBe(
      'noise',
    );
  });
  it('white noise at about 17 dB: saved, breathiness and resonance not compared', () => {
    expect(excluded(take(rec.samples.map((v) => v + 0.0105 * rnd())))).toEqual({
      breath: 'noise',
      scale: 'noise',
    });
  });
  it('half the text: too short, with the words found', () => {
    const t = take(rec.samples.slice(0, rec.samples.length >> 1));
    expect(t.fatal).toMatchObject({
      reason: 'short',
      meter: { label: 'Words' },
    });
  });
  it('the take played backwards: not the text', () => {
    expect(reason(take(Float32Array.from([...rec.samples].reverse())))).toBe(
      'text',
    );
  });
  it('a steady tone: not enough speech', () => {
    const tone = new Float32Array(16000 * 30).map(
      (_, i) => 0.2 * Math.sin((2 * Math.PI * 200 * i) / 16000),
    );
    expect(take(tone).fatal).toMatchObject({ reason: 'speech', meter: null });
  });
  it('a 3 kHz low-pass: saved, resonance and weight not compared', () => {
    expect(excluded(take(lowpass(rec.samples, 3000)))).toEqual({
      scale: 'band',
      weight: 'band',
    });
  });
  it('a 4 kHz link (voice and noise cut): resonance and weight not compared', () => {
    expect(excluded(take(lowpass(rec.samples, 3800)))).toEqual({
      scale: 'band',
      weight: 'band',
    });
  });
  it('the estimate: none with the band cut, and for the clean take what it always gave', () => {
    const model = JSON.parse(
      readFileSync(resolve(process.cwd(), '../bench/m3/m3_model.json'), 'utf8'),
    ) as M3Model;
    const view = (x: Float32Array) => {
      const t = take(x);
      if (t.fatal) throw new Error(t.fatal.reason);
      return perceptionView(model, t.result);
    };
    for (const fc of [3000, 3900, 4500])
      expect(view(lowpass(rec.samples, fc)).kind, `${fc} Hz`).toBe('band');
    const v = view(rec.samples);
    if (v.kind !== 'estimate') throw new Error(v.kind);
    expect(v.title).toBe('May sound feminine');
    expect(v.heard.at).toBeCloseTo(0.932045, 6);
    expect(v.heard.lo).toBeCloseTo(0.432363, 6);
    expect(v.heard.hi).toBeCloseTo(1.232059, 6);
  });
  it('the pause noise cut at 3.5 kHz but not the voice (lossy coding, noise reduction): nothing left out', () => {
    const checks = eng.dsp.check(rec.samples, rec.rate);
    const cut = lowpass(rec.samples, 3500);
    const x = Float32Array.from(rec.samples);
    for (const [a, b] of checks.pause_runs)
      for (
        let i = Math.round(a * 16000);
        i < Math.min(x.length, Math.round(b * 16000));
        i++
      )
        x[i] = cut[i];
    const t = take(x);
    // the pause spectrum alone does fall: the voice is what clears it
    const p = eng.dsp.check(x, 16000).band_db;
    expect((p[4] + p[5]) / 2 - Math.max(...p.slice(8, 13))).toBeGreaterThan(20);
    expect(
      t.fatal
        ? null
        : t.result.checks.findings.find((f) => f.id === 'bandlimit')?.status,
    ).toBe('pass');
    expect(excluded(t)).toEqual({});
  });
  it('a whisper with no vowel to measure comes to "no vowels", not to an error', () => {
    const t = take(whisper(rec.samples, rec.rate, 0.9));
    expect(t.fatal?.reason).toBe('speech');
  });
  it('the browser kept its processing on: weight not compared', () => {
    const t = analyzeTake(eng, rec.samples, rec.rate, 'rainbow', {
      browserProcessing: true,
    });
    expect(t.fatal ? null : t.result.quality!.excluded).toEqual({
      weight: 'processing',
    });
  });
});
