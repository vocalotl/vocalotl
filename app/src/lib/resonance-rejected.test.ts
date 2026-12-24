// Where the page rejects a recording's resonance, the readers that place, rank, compare or draw by it get none.
import { describe, expect, it } from 'vitest';
import { goalRows, newGoal, partCi, partValue, startOf } from './goal';
import { closestList } from './maplist';
import { resonanceOf } from './quality';
import { nearestVoices, type Reference } from './reference';
import { mkSession } from './testkit';

const ok = mkSession('a', '2026-01-01T12:00:00Z', { scale: 1.0 });
const cut = mkSession('b', '2026-01-08T12:00:00Z', { scale: 1.2 });
cut.result.quality = { excluded: { scale: 'band' }, notes: [] };
// voice 0 has your pitch and another resonance, voice 1 your resonance and another pitch
const ref: Reference = {
  n: 2,
  f0: [200, 120],
  scale: [0.8, 1.2],
  lo: [0, 0],
  hi: [0, 0],
  label: ['F', 'M'],
  corpus: ['x', 'x'],
  clip: ['c0', 'c1'],
};

describe('a rejected resonance', () => {
  it('has no value and no range, and keeps its reason', () => {
    expect(resonanceOf(cut.result)).toEqual({
      scale: NaN,
      ci: null,
      why: 'band',
    });
    expect(resonanceOf(ok.result).scale).toBe(1.0);
    expect(partValue(cut.result, 'sc')).toBeNaN();
    expect(partCi(cut.result, 'sc')).toBeNull();
    expect(startOf(cut).sc).toBeUndefined();
  });
  it('a goal row prints the latest number, with no range, start or arrow', () => {
    const rows = goalRows(newGoal('mix', startOf(ok)), ok, cut);
    expect(rows.find((r) => r.part === 'sc')).toMatchObject({
      label: 'Not compared',
      now: 1.2,
      ci: null,
    });
    const back = goalRows(newGoal('mix', startOf(cut)), cut, ok);
    expect(back.find((r) => r.part === 'sc')?.base).toBeNull();
  });
  it('near voices are ranked by pitch alone, with no resonance difference', () => {
    expect(nearestVoices(ref, 200, 1.2).map((n) => n.index)).toEqual([0, 1]);
    expect(nearestVoices(ref, 190, NaN).map((n) => n.index)).toEqual([0, 1]);
    const you = { f0: 125, scale: NaN, f0Ci: null, ci: null };
    const rows = closestList(ref, [true, true], you, 2);
    expect(rows.map((r) => r.i)).toEqual([1, 0]);
    expect(rows.every((r) => r.sc === null)).toBe(true);
  });
});
