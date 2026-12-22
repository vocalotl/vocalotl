import { describe, expect, it } from 'vitest';
import { breathState, lanePos, TOO_NOISY_DB, verdict } from './liveown';

const r = (value: number | null, noise: number | null) => ({
  value,
  noise,
  speech_s: 3,
});

describe('breathiness state', () => {
  it('without a baseline the row asks for recordings, whatever is heard', () => {
    expect(breathState(r(15, 40), null)).toBe('needbase');
  });
  it('no reading yet, or no speech: none', () => {
    expect(breathState(null, 14)).toBe('none');
    expect(breathState(r(null, null), 14)).toBe('none');
  });
  it(`speech over noise below ${TOO_NOISY_DB} dB is too noisy, even with a value`, () => {
    expect(breathState(r(15, 27.9), 14)).toBe('noisy');
    expect(breathState(r(15, 28), 14)).toBe('reading');
    expect(breathState(r(null, 20), 14)).toBe('noisy');
  });
  it('a value with no voice over noise figure (speech with no pause) is not read', () => {
    expect(breathState(r(15, null), 14)).toBe('none');
  });
});

describe('against your usual', () => {
  it('within the 2.6 dB band is usual', () => {
    expect(verdict(16.5, 14)).toBe('usual');
    expect(verdict(11.5, 14)).toBe('usual');
    expect(verdict(16.7, 14)).toBe('higher');
    expect(verdict(11.3, 14)).toBe('lower');
  });
  it('the band is the middle of the lane and the ends are held in', () => {
    expect(lanePos(14, 14)).toBe(0.5);
    expect(lanePos(16.6, 14)).toBeCloseTo(0.65, 5);
    expect(lanePos(11.4, 14)).toBeCloseTo(0.35, 5);
    expect(lanePos(60, 14)).toBe(0.98);
    expect(lanePos(-60, 14)).toBe(0.02);
  });
});
