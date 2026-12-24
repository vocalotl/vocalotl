// Which factor widens the range, shown with stand-ins that differ (the real ones for noise and a narrow band are equal).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Finding } from './dsp';
import type { M3Model } from './m3';
import { perceptionView } from './perception';
import { heardUse } from './quality';
import { mkSession } from './testkit';

vi.mock('../../../data/app/constants.json', async (original) => {
  const file = (await original()) as { default: Record<string, unknown> };
  const constants = {
    ...file.default,
    range_factors: {
      heard: {
        good: 1,
        band_5_to_7_khz: 1.5,
        noise_15_to_20_db: 3,
        vowels_10_to_19: 2,
      },
      measurements: { vdisp: 1 },
    },
  };
  return { ...constants, default: constants };
});

const narrow: Finding = {
  id: 'bandlimit',
  status: 'suspect',
  value: 6000,
  detail: '',
};
const result = (findings: Finding[]) => {
  const r = mkSession('a', '2026-12-24T00:00:00Z', {
    f0MedianHz: 165,
    f0P90Hz: 205,
    f0SdSt: 2.6,
    scale: 0.99,
    scaleCi: [0.97, 1.01],
    f2NormMedian: 0,
    sPeakHzMedian: 5500,
    vowelDispersion: 0.3,
    vowelCategories: 8,
  }).result;
  r.checks = { ...r.checks, findings };
  return r;
};
const model = JSON.parse(
  readFileSync(resolve(process.cwd(), '../bench/m3/m3_model.json'), 'utf8'),
) as M3Model;

describe('the narrow band', () => {
  it('takes its own factor, not the one for noise', () => {
    expect(heardUse(result([narrow])).factor).toBe(1.5);
  });
  it('and that factor reaches the width of the range', () => {
    const width = (r: ReturnType<typeof result>) => {
      const v = perceptionView(model, r);
      if (v.kind !== 'estimate') throw new Error(v.kind);
      return v.heard.hi - v.heard.lo;
    };
    const without = result([]);
    without.cues.sPeakHzMedian = null;
    // the same six measurements, so only the factor differs
    expect(width(result([narrow]))).toBeGreaterThan(width(without) * 1.1);
  });
});
