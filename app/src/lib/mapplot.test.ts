import { describe, expect, it } from 'vitest';
import { IDENTITY, toScreen } from './mapgeom';
import { countInView } from './mapplot';

const box = { w: 400, h: 300, l: 50, r: 10, t: 10, b: 40 };

describe('voices in view', () => {
  it('counts the voices inside the plot, edges included', () => {
    const x = [50, 390, 391, 200];
    const y = [10, 260, 100, 261];
    expect(countInView([0, 1, 2, 3], x, y, IDENTITY, box)).toBe(2);
    expect(countInView([1], x, y, { k: 2, x: 0, y: 0 }, box)).toBe(0);
  });
  it('is the same set of voices as a check of each mark on the screen, at every zoom', () => {
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ids = Array.from({ length: 2000 }, (_, i) => i);
    const x = Float64Array.from(ids, () => rnd() * box.w);
    const y = Float64Array.from(ids, () => rnd() * box.h);
    for (const k of [1, 1.6, 2.56, 4, 12]) {
      const v = { k, x: -rnd() * box.w * (k - 1), y: -rnd() * box.h * (k - 1) };
      const seen = ids.filter((i) => {
        const [px, py] = toScreen(v, x[i], y[i]);
        return (
          px >= box.l &&
          px <= box.w - box.r &&
          py >= box.t &&
          py <= box.h - box.b
        );
      });
      expect(ids.filter((i) => countInView([i], x, y, v, box))).toEqual(seen);
      expect(countInView(ids, x, y, v, box)).toBe(seen.length);
    }
  });
});
