// parseAnalysis takes what dsp.wasm really returns, and nothing with a renamed, missing, extra or wrongly empty field.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadDsp, type AnalysisJson, type Dsp } from './dsp';
import { parseAnalysis } from './parseAnalysis';

let dsp: Dsp;
let voiced: AnalysisJson;
let silent: AnalysisJson;
const request = {
  intervals: [{ label: 'AA', start: 0.2, end: 0.6 }],
  speech: [[0, 4]],
  pauses: [],
  s_intervals: [],
  f0_track: true,
  cpps: true,
  cpps_fit: 'robust',
  scale_method: 2,
};
/** 4 s of a 200 Hz voice-like tone: enough voice for pitch numbers. */
const tone = Float32Array.from({ length: 4 * 16000 }, (_, i) => {
  let x = 0;
  for (let k = 1; k <= 20; k++)
    x += Math.sin((2 * Math.PI * 200 * k * i) / 16000) / k;
  return x * 0.1;
});

beforeAll(async () => {
  dsp = await loadDsp(
    readFileSync(resolve(process.cwd(), 'public/data/dsp.wasm')),
  );
  voiced = dsp.analyze(tone, 16000, request);
  silent = dsp.analyze(new Float32Array(16000), 16000, {
    ...request,
    intervals: [],
    speech: [],
  });
});

type Spoil = (r: Record<string, any>) => void;

describe('parseAnalysis', () => {
  it('takes a result with voice and one with silence', () => {
    expect(voiced.f0.median_hz).toBeCloseTo(200, 0);
    expect(silent.f0.median_hz).toBeNull();
    expect(silent.formants.scale).toBeNull();
  });
  it('takes the error of the dsp as it is', () => {
    expect(parseAnalysis({ error: 'bad request' }).error).toBe('bad request');
  });
  it('refuses a missing, renamed or extra field', () => {
    const bad: Spoil[] = [
      (r) => delete r.cues.s_peak_hz_median,
      (r) => {
        r.f0.median_st = r.f0.median_st_re100;
        delete r.f0.median_st_re100;
      },
      (r) => {
        r.formants.scaleCi = r.formants.scale_ci95;
        delete r.formants.scale_ci95;
      },
      (r) => (r.cues.new_cue = 1),
      (r) => (r.extra = 1),
      (r) => delete r.weight,
      (r) => (r.formants.scale_ci95 = [1]),
      (r) => (r.cues.s_n_tokens = 1.5),
      (r) => (r.f0.track[0] = '200'),
    ];
    for (const spoil of bad) {
      const r = structuredClone(voiced) as unknown as Record<string, any>;
      spoil(r);
      expect(() => parseAnalysis(r), spoil.toString()).toThrow(/^analysis:/);
    }
  });
  it('refuses an empty value where there is something to measure', () => {
    const bad: Spoil[] = [
      (r) => (r.f0.median_hz = null),
      (r) => (r.f0.sd_st = null),
      (r) => (r.duration_s = null),
      (r) => {
        r.formants.tokens_used = 3;
        r.formants.n_values = 12;
      },
    ];
    for (const [i, spoil] of bad.entries()) {
      const from = i < 3 ? voiced : silent;
      const r = structuredClone(from) as unknown as Record<string, any>;
      spoil(r);
      expect(() => parseAnalysis(r), spoil.toString()).toThrow(/^analysis:/);
    }
  });
});
