import { describe, expect, it } from 'vitest';
import { Classifier, type Frame } from './livepitch';
import { runs, smoothPath, tracePoints } from './livetrace';

const frames = (fs: number[]): Frame[] => {
  const c = new Classifier();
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
    const p = tracePoints(frames([...rep(180, 10), ...rep(0, 30), ...rep(180, 10)]), 0);
    expect(p).toHaveLength(2);
    expect(runs(p)).toHaveLength(2);
  });
  it('mark a slice of only flagged readings as uncertain', () => {
    const p = tracePoints(frames([...rep(180, 20), ...rep(70, 3), ...rep(0, 7)]), 0);
    const last = p[p.length - 1];
    expect(last.u).toBe(true);
    expect(runs(p).map((r) => r.u)).toEqual([false, true]);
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
    expect(smoothPath([[0, 0], [10, 5], [20, 5]])).toMatch(/^M0.0 0.0Q10.0 5.0 15.0 5.0L20.0 5.0$/);
  });
});
