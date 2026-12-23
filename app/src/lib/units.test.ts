import { describe, expect, it } from 'vitest';

import { noiseRel } from './measures';
import { semitones, stToHz } from './units';
import { VQ_F0_RANGE_ST } from './voicequality';

describe('units', () => {
  it('semitones and stToHz', () => {
    expect(semitones(200, 100)).toBe(12);
    expect(semitones(100, 200)).toBe(-12);
    expect(stToHz(12)).toBe(200);
    expect(stToHz(semitones(173, 100))).toBeCloseTo(173, 10);
  });
  it('the voice-quality pitch range is the pitch noise limit, 3.8 st', () => {
    expect(VQ_F0_RANGE_ST).toBe(12 * Math.log2(1 + noiseRel('f0_med')));
    expect(VQ_F0_RANGE_ST.toFixed(1)).toBe('3.8');
  });
});
