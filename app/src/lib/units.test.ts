import { describe, expect, it } from 'vitest';
import { SDC_F0_REL, SDC_F0_ST } from './change';
import { semitones, stToHz } from './units';
import { VQ_F0_RANGE_ST } from './voicequality';

describe('units', () => {
  it('semitones and stToHz', () => {
    expect(semitones(200, 100)).toBe(12);
    expect(semitones(100, 200)).toBe(-12);
    expect(stToHz(12)).toBe(200);
    expect(stToHz(semitones(173, 100))).toBeCloseTo(173, 10);
  });
  it('the pitch SDC in semitones is 3.8, the same number the voice-quality pitch range uses', () => {
    expect(SDC_F0_ST).toBe(12 * Math.log2(1 + SDC_F0_REL));
    expect(SDC_F0_ST.toFixed(1)).toBe('3.8');
    expect(VQ_F0_RANGE_ST).toBe(SDC_F0_ST);
  });
});
