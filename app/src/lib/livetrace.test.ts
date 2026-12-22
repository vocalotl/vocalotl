import { describe, expect, it } from 'vitest';
import { Classifier, ROUND2, type Frame } from './livepitch';
import { runs, smoothPath, tracePoints } from './livetrace';

// the trace's own rules, on frames as round 2's classifier (no gate, no smoothing) shows them
const frames = (fs: number[]): Frame[] => {
  const c = new Classifier(ROUND2);
  fs.forEach((f) => c.push(f));
  return c.frames;
};
const rep = (f: number, n: number) => Array<number>(n).fill(f);

describe('trace points', () => {
  it('give one point per 100 ms: the median of the counted readings', () => {
    const p = tracePoints(frames([...rep(180, 10), ...rep(190, 10)]), 0);
    expect(p.map((x) => x.f)).toEqual([180, 190]);
    expect(p.every((x) => !x.u)).toBe(true);
  });
  it('leave gaps where there is no voice', () => {
    const p = tracePoints(
      frames([...rep(180, 10), ...rep(0, 30), ...rep(180, 10)]),
      0,
    );
    expect(p).toHaveLength(2);
    expect(runs(p)).toHaveLength(2);
  });
  it('mark a slice of only flagged readings as uncertain', () => {
    const p = tracePoints(
      frames([...rep(180, 20), ...rep(60, 3), ...rep(0, 7)]),
      0,
    );
    const last = p[p.length - 1];
    expect(last.u).toBe(true);
    expect(runs(p).map((r) => r.u)).toEqual([false, true]);
  });
  // Slices were counted from the window's left edge, which moves 40 ms with every update, so every point of the line moved too.
  it('do not change as the window scrolls: a point keeps its pitch and moves only in time', () => {
    const fs = frames(
      Array.from(
        { length: 300 },
        (_, i) => 150 * 2 ** ((3 * Math.sin(i / 7)) / 12),
      ),
    );
    const a = tracePoints(fs, 100, 10);
    const b = tracePoints(fs, 104, 10);
    const byT = new Map(a.map((p) => [Math.round((p.t - 0.04) * 1000), p.f]));
    const same = b.filter((p) => byT.get(Math.round(p.t * 1000)) === p.f);
    expect(b.length).toBeGreaterThan(15);
    expect(same.length).toBe(b.length);
  });
  it('keep to the window', () => {
    const p = tracePoints(frames(rep(180, 50)), 20, 10);
    expect(p).toHaveLength(3);
    expect(p[0].t).toBeCloseTo(0.05);
  });
});

describe('smooth path', () => {
  it('needs two points and ends on the last one', () => {
    expect(smoothPath([[0, 0]])).toBe('');
    expect(
      smoothPath([
        [0, 0],
        [10, 5],
        [20, 5],
      ]),
    ).toMatch(/^M0.0 0.0Q10.0 5.0 15.0 5.0L20.0 5.0$/);
  });
});
