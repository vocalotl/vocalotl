import { describe, expect, it } from 'vitest';
import { breathState, lanePos, verdict } from './liveown';

const r = (value: number | null, too_noisy: boolean | null) => ({
  value,
  too_noisy,
  speech_s: 3,
});

describe('breathiness state', () => {
  it('without a baseline the row asks for recordings, whatever is heard', () => {
    expect(breathState(r(15, false), null)).toBe('needbase');
  });
  it('no reading yet, or no speech: none', () => {
    expect(breathState(null, 14)).toBe('none');
    expect(breathState(r(null, null), 14)).toBe('none');
  });
  it('a room judged too noisy shows no reading, even with a value', () => {
    expect(breathState(r(15, true), 14)).toBe('noisy');
    expect(breathState(r(15, false), 14)).toBe('reading');
    expect(breathState(r(null, true), 14)).toBe('noisy');
  });
  it('a value in a room that cannot be judged (speech with no pause) is not read', () => {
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
