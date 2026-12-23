import { describe, expect, it } from 'vitest';
import type { Goal } from './goal';
import {
  dotTarget,
  dotWords,
  needsWords,
  RES_PRESETS,
  voicedFor,
  type Dot,
} from './livedots';
import { Classifier, HOP_S, type Frame } from './livepitch';

const goal = (sc: object) => ({ obj: { sc } }) as unknown as Goal;
const G = { kind: 'goal' } as const;
const frames = (parts: [f: number, s: number][]): Frame[] => {
  const c = new Classifier();
  for (const [f, s] of parts)
    for (let i = 0; i < Math.round(s / HOP_S); i++) c.push(f);
  return c.frames;
};

describe('what the dots are held against', () => {
  it('a raise or lower goal is your start with that side shaded', () => {
    const t = dotTarget(G, goal({ o: 'raise' }), 0.96);
    expect(t).toMatchObject({ start: true, shade: 'above', band: null });
    expect(t.ref).toBeCloseTo(Math.log(0.96), 12);
    expect(dotTarget(G, goal({ o: 'lower' }), 0.96).shade).toBe('below');
    expect(dotTarget(G, goal({ o: 'keep' }), 0.96).shade).toBeNull();
  });
  it('a preset shows its band instead, from the start when there is one', () => {
    const t = dotTarget({ kind: 'preset', id: 'fem' }, null, 0.96);
    expect(t.shade).toBeNull();
    expect(t.band!.lo).toBeCloseTo(Math.log(RES_PRESETS.fem[0] / 0.96), 12);
    expect(t.band!.hi).toBeCloseTo(Math.log(RES_PRESETS.fem[1] / 0.96), 12);
  });
  it('without a start value there is no start line, and the preset band sits on the reference voice', () => {
    const t = dotTarget({ kind: 'preset', id: 'masc' }, null, null);
    expect(t).toMatchObject({ start: false, ref: 0, shade: null });
    expect(t.band!.hi).toBeCloseTo(Math.log(0.98), 12);
    expect(dotTarget(G, goal({ o: 'raise' }), null)).toMatchObject({
      start: false,
      shade: null,
      band: null,
    });
  });
  it('a goal range is a band', () => {
    const t = dotTarget(G, goal({ o: 'target', lo: 1.0, hi: 1.1 }), 1);
    expect(t.band).toMatchObject({ preset: null });
    expect(t.band!.hi).toBeCloseTo(Math.log(1.1), 12);
  });
});

describe('needs words', () => {
  const held = frames([[180, 4]]);
  const dot: Dot = { t: 0.5, v: 0 };
  it('after 3 s of voice without a vowel', () => {
    expect(needsWords(held, [dot], 4)).toBe(true);
    expect(needsWords(held, [], 4)).toBe(true);
    expect(needsWords(frames([[180, 2.5]]), [], 2.5)).toBe(false);
    expect(needsWords(held, [{ t: 1.5, v: 0 }], 4)).toBe(false);
  });
  it('a short break does not end the voice, a pause does', () => {
    expect(
      voicedFor(
        frames([
          [180, 2],
          [0, 0.2],
          [180, 2],
        ]),
      ),
    ).toBeGreaterThan(4);
    expect(
      voicedFor(
        frames([
          [180, 3],
          [0, 0.6],
          [180, 1],
        ]),
      ),
    ).toBeLessThan(1.1);
    expect(
      voicedFor(
        frames([
          [180, 4],
          [0, 1],
        ]),
      ),
    ).toBe(0);
  });
  it('never without a labeller, and not while it lags behind the voice', () => {
    expect(needsWords(held, [], null)).toBe(false);
    expect(needsWords(held, [{ t: 0.9, v: 0 }], 3)).toBe(false);
  });
});

describe('the lane in words', () => {
  const t = dotTarget(G, goal({ o: 'raise' }), 1);
  it('summarises, and never gives a value or an average', () => {
    expect(dotWords([], t, true)).toBe('Resonance. Each vowel becomes a dot.');
    expect(dotWords([], t, false)).toBe(
      'Resonance, no vowels in the last 10 seconds.',
    );
    expect(
      dotWords(
        [
          { t: 1, v: 0.05 },
          { t: 2, v: -0.05 },
        ],
        t,
        false,
      ),
    ).toBe('Resonance, last 10 seconds: 2 vowels, 1 brighter than your start.');
    expect(dotWords([{ t: 1, v: 0 }], { ...t, start: false }, false)).toBe(
      'Resonance, last 10 seconds: 1 vowel.',
    );
  });
});
