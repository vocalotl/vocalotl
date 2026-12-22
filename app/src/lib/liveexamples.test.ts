import { describe, expect, it } from 'vitest';
import { pickVoice, tone, voicesNear } from './liveexamples';
import type { Reference } from './reference';

describe('tone', () => {
  it('is a steady tone at the pitch', () => {
    const x = tone(190, 1, 16000);
    expect(x.length).toBe(16000);
    expect(x[0]).toBe(0);
    expect(Math.max(...x)).toBeGreaterThan(3000);
  });
});

function ref(): Reference {
  const f0: number[] = [];
  const scale: number[] = [];
  const clip: string[] = [];
  for (let i = 0; i < 40; i++) {
    f0.push(185 + (i % 10));
    scale.push(0.9 + i * 0.005);
    clip.push(i === 3 ? '' : `c${i}`);
  }
  f0.push(110);
  scale.push(1);
  clip.push('low');
  return {
    n: f0.length,
    f0,
    scale,
    lo: scale,
    hi: scale,
    label: f0.map(() => 'F'),
    corpus: f0.map(() => 'VCTK'),
    clip,
  };
}
describe('comparison voices', () => {
  it('uses only voices with a clip, near the pitch', () => {
    const v = voicesNear(ref(), 190);
    expect(v.length).toBeGreaterThan(5);
    expect(v.some((x) => x.clip === '')).toBe(false);
    expect(v.some((x) => x.clip === 'low')).toBe(false);
  });
  it('picks the same brighter and darker voices every time, at the same pitch', () => {
    const r = ref();
    const b = pickVoice(r, 190, 'brighter')!;
    const d = pickVoice(r, 190, 'darker')!;
    expect(b.scale).toBeGreaterThan(d.scale);
    expect(pickVoice(r, 190, 'brighter')).toEqual(b);
    expect(Math.abs(Math.log2(b.f0 / d.f0)) * 12).toBeLessThan(2);
    expect(pickVoice(r, 190, 'nearest')!.f0).toBe(190);
    expect(pickVoice(r, 190, 'typical', d.scale)!.scale).toBeLessThanOrEqual(
      d.scale + 0.03,
    );
  });
  it('gives nothing when no voice has a clip', () => {
    expect(pickVoice({ ...ref(), clip: [] }, 190, 'nearest')).toBeNull();
  });
});
