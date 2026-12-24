import { describe, expect, it } from 'vitest';
import file from '../../../data/app/voices.json';
import { parseVoices } from './reference';

const copy = () => structuredClone(file) as unknown as Record<string, any>;

describe('the map voices file', () => {
  it('loads, with pitch and resonance as the map plots them', () => {
    const ref = parseVoices(file);
    expect(ref.n).toBe(file.n);
    expect(ref.f0).toEqual(file.values.f0_med);
    expect(ref.scale).toEqual(file.values.ln_s);
  });
  it('is refused in any other shape', () => {
    const bad: ((f: Record<string, any>) => void)[] = [
      (f) => (f.extra = 1),
      (f) => delete f.dur,
      (f) => (f.schema = 'vocalotl-voices/2'),
      (f) => f.label.pop(),
      (f) => (f.label[0] = 'X'),
      (f) => delete f.values.vdisp,
      (f) => (f.values.f0_med[0] = null),
      (f) => (f.values.ln_s[0] = null),
      (f) => (f.values.f2n[0] = null),
      (f) => (f.values.f2n[0] = '1'),
      (f) => (f.heard.at[0] = 'x'),
      (f) => delete f.heard.less,
    ];
    for (const spoil of bad) {
      const f = copy();
      spoil(f);
      expect(() => parseVoices(f), spoil.toString()).toThrow(/voices:/);
    }
  });
  it('takes an empty value where the measurement can be left out', () => {
    const f = copy();
    f.values.ln_speak[0] = null;
    expect(parseVoices(f).values!.ln_speak[0]).toBeNull();
  });
});
