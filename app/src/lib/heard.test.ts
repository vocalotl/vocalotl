import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  crossesMiddle,
  heardOf,
  onScale,
  place,
  rangeText,
  rangeTitle,
  share,
  takeHeard,
  takeText,
  takeSpan,
} from './heard';
import {
  llrScorer,
  scoreVector,
  typicalLlr,
  type M3Cue,
  type M3Model,
} from './m3';

const root = resolve(process.cwd(), '..');
const json = (p: string) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
const model = json('bench/m3/m3_model.json') as M3Model;
const cases = json('app/src/lib/m3_parity.fixture.json').cases as {
  values: Record<M3Cue, number | null>;
  v_ln_s: number;
  p_true: number;
  less_certain: boolean;
}[];
const valuesOf = (c: { values: Record<M3Cue, number | null> }) =>
  Object.fromEntries(
    Object.entries(c.values).map(([k, v]) => [k, v ?? NaN]),
  ) as Record<M3Cue, number>;
const zero = model.cues.map(() => model.cues.map(() => 0));
/** A synthetic voice at share `u` of the way from the masculine class mean to the feminine one. */
function voice(u: number, missing: M3Cue[] = []) {
  const { center, scale } = model.standardisation;
  const [f, m] = model.classes.mu;
  return Object.fromEntries(
    model.cues.map((c, i) => [
      c,
      missing.includes(c as M3Cue)
        ? NaN
        : center[i] + (m[i] + u * (f[i] - m[i])) * scale[i],
    ]),
  ) as Record<M3Cue, number>;
}
const NO_PITCH_RES: M3Cue[] = ['f0_med', 'f0_p90', 'f0_sd', 'ln_s'];

describe('heard-as table', () => {
  const t = {
    less: [0, 0, 1, 0],
    at: [0.3, 1.2, null, null],
    lo: [-0.1, 0.9, null, null],
    hi: [0.8, 1.6, null, null],
  };
  it('reads a voice, a less certain one and one the table does not have', () => {
    expect(heardOf(t, 0)).toEqual({ at: 0.3, lo: -0.1, hi: 0.8 });
    expect(heardOf(t, 2)).toBeNull();
    expect(heardOf(t, 3)).toBeNull();
    expect(heardOf(t, 9)).toBeUndefined();
    expect(heardOf(undefined, 0)).toBeUndefined();
  });
  it('rings the voices whose bar crosses the middle, never a less certain one', () => {
    expect([0, 1, 2, 3, 9].map((i) => crossesMiddle(t, i))).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
  });
  it('is in the reference table row for row', () => {
    const ref = json('data/app/voices.json');
    const file = json('data/reference/heard.json');
    expect(ref.n).toBe(file.n);
    const columns = ['at', 'hi', 'less', 'lo', 'q1', 'q3'];
    expect(Object.keys(ref.heard).sort()).toEqual(columns);
    for (const k of columns) expect(ref.heard[k]).toEqual(file[k]);
  });
});

describe('the drawn scale and its words', () => {
  it('runs from -1.5 to 1.5 and holds what is past an end to it', () => {
    expect([-9, -1.5, 0, 0.75, 1.5, 9].map(onScale)).toEqual([
      0, 0, 50, 75, 100, 100,
    ]);
    expect(share({ lo: 1, hi: 4 })).toBe(17);
    expect(share({ lo: 2, hi: 4 })).toBe(0);
  });
  it('names a position by its side and end', () => {
    expect([-1.01, -1, -0.21, -0.2, 0.2, 0.21, 1, 1.01].map(place)).toEqual([
      'the masculine end',
      'the masculine side',
      'the masculine side',
      'ambiguous',
      'ambiguous',
      'the feminine side',
      'the feminine side',
      'the feminine end',
    ]);
    expect(rangeText({ lo: 0.3, hi: 0.9 })).toBe(
      'the feminine side, 20 % of the scale',
    );
    expect(rangeText({ lo: 0, hi: 0.85 })).toBe(
      'from ambiguous to the feminine side, 28 % of the scale',
    );
  });
  it('counts exactly 0.2 as the middle in the headline as in the words', () => {
    expect(place(0.2)).toBe('ambiguous');
    expect(place(-0.2)).toBe('ambiguous');
    expect(rangeTitle({ lo: 0.2, at: 0.6, hi: 1.1 })).toBe(
      'Ambiguous to feminine',
    );
    expect(rangeTitle({ lo: -1.1, at: -0.6, hi: -0.2 })).toBe(
      'Masculine to ambiguous',
    );
  });
  it('never headlines away a side the bar covers beyond 0.2', () => {
    const omits: string[] = [];
    for (let a = -60; a <= 60; a++)
      for (let b = a; b <= 60; b++) {
        const r = { lo: a / 20, at: (a + b) / 40, hi: b / 20 };
        const t = rangeTitle(r);
        // a range over all three parts is named by where its point is
        if (r.lo < -0.2 && r.hi > 0.2) continue;
        if (
          r.lo < -0.2 &&
          /^(May sound feminine|Ambiguous to feminine)$/.test(t)
        )
          omits.push(`${r.lo} ${r.hi} ${t}`);
        if (
          r.hi > 0.2 &&
          /^(May sound masculine|Masculine to ambiguous)$/.test(t)
        )
          omits.push(`${r.lo} ${r.hi} ${t}`);
      }
    expect(omits.slice(0, 5)).toEqual([]);
  });
  it('gives no share of the scale to a range wholly past an end', () => {
    expect(rangeText({ lo: 1.7, hi: 2.4 })).toBe('past the feminine end');
    expect(rangeText({ lo: -2.4, hi: -1.7 })).toBe('past the masculine end');
    expect(rangeText({ lo: 1.2, hi: 2.4 })).toBe(
      'the feminine end, 10 % of the scale',
    );
  });
  it('says a take and its range in one sentence', () => {
    expect(takeText({ at: 0.5, lo: 0.3, hi: 0.9 })).toBe(
      'This take: the feminine side. Possible range: the feminine side, 20 % of the scale.',
    );
  });
  it('names the parts of the scale a range covers, and lets the point decide when it covers all three', () => {
    const title = (lo: number, hi: number, at = (lo + hi) / 2) =>
      rangeTitle({ lo, at, hi });
    expect(title(-0.7, 0.8)).toBe('Wide range'); // half the scale
    expect(title(-0.7, 0.75)).not.toBe('Wide range');
    expect(title(0.21, 1.1)).toBe('May sound feminine');
    expect(title(-1.1, -0.21)).toBe('May sound masculine');
    expect(title(-0.2, 0.2)).toBe('Ambiguous');
    expect(title(0.19, 1.1)).toBe('Ambiguous to feminine');
    expect(title(-0.2, 0.21)).toBe('Ambiguous to feminine'); // two parts, however little of the second
    expect(title(-0.21, 0.2)).toBe('Masculine to ambiguous');
    expect(title(-0.41, 0.6, 0.5)).toBe('Ambiguous to feminine'); // all three
    expect(title(-0.6, 0.41, -0.5)).toBe('Masculine to ambiguous');
    expect(title(-0.5, 0.5, 0.1)).toBe('Ambiguous');
  });
});

describe('takeSpan (one take of your own recording)', () => {
  afterEach(() => vi.restoreAllMocks());
  const span = (u: number, missing: M3Cue[] = []) =>
    takeSpan(model, voice(u, missing), 1e-4)!;

  it('is the take itself when takes do not differ', () => {
    const tiny = zero.map((r, a) => r.map((_, b) => (a === b ? 1e-18 : 0)));
    const x = voice(0.7);
    const { at } = takeHeard(model, x, 1e-4);
    const s = takeSpan(model, x, 1e-4, tiny)!;
    expect(s.lo).toBeCloseTo(at, 6);
    expect(s.hi).toBeCloseTo(at, 6);
  });
  it('is the same for the same recording, without chance or the clock', () => {
    const first = takeHeard(model, voice(0.5), 1e-4);
    const no = () => {
      throw new Error('takeSpan must not read chance or the clock');
    };
    vi.spyOn(Math, 'random').mockImplementation(no);
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(no);
    vi.spyOn(Date, 'now').mockImplementation(no);
    vi.spyOn(performance, 'now').mockImplementation(no);
    expect(takeHeard(model, voice(0.5), 1e-4)).toEqual(first);
  });
  it('puts typical voices near -1 and 1, whatever was measured', () => {
    for (const missing of [[], NO_PITCH_RES]) {
      // the class mean is a little further out than the class's voices are on average
      const f = takeHeard(model, voice(1, missing), 1e-4).at;
      const m = takeHeard(model, voice(0, missing), 1e-4).at;
      expect(f).toBeGreaterThan(0.9);
      expect(f).toBeLessThan(1.2);
      expect(m).toBeLessThan(-0.7);
      expect(m).toBeGreaterThan(-1.2);
    }
  });
  it('straddles the middle for a voice between the two, lies to one side of it for a lopsided one, and is narrow next to a wide one', () => {
    const middle = span(0.5);
    expect(middle.lo).toBeLessThan(0);
    expect(middle.hi).toBeGreaterThan(0);
    const lop = span(0.68);
    expect(lop.lo).toBeGreaterThan(middle.lo);
    expect(rangeTitle({ ...lop, at: (lop.lo + lop.hi) / 2 })).toBe(
      'Ambiguous to feminine',
    );
    const clear = span(0.95);
    expect(rangeTitle({ ...clear, at: (clear.lo + clear.hi) / 2 })).toBe(
      'May sound feminine',
    );
    expect(share(middle)).toBeLessThan(40);
  });
  it('is longer when pitch and resonance were not measured', () => {
    const all = share(span(0.68));
    const few = span(0.68, NO_PITCH_RES);
    expect(share(few)).toBeGreaterThan(all * 1.5);
    expect(rangeTitle({ ...few, at: (few.lo + few.hi) / 2 })).toBe(
      'Wide range',
    );
  });
  it('runs past either end, and lies wholly past it for a voice far beyond the typical ones', () => {
    expect(span(1.2).hi).toBeGreaterThan(1.5);
    expect(span(-0.2).lo).toBeLessThan(-1.5);
    expect(span(1.55).lo).toBeGreaterThan(1.5);
    expect(span(-0.75).hi).toBeLessThan(-1.5);
  });
});

describe('the same numbers as the Python export (bench/mapheard/gen_heard_fixture.py, synthetic cues)', () => {
  const fx = json('app/src/lib/heard_range.fixture.json') as {
    cases: {
      kind: 'full' | 'missing' | 'past' | 'correlated' | 'less';
      values: Record<M3Cue, number | null>;
      v_ln_s: number;
      at: number;
      lo: number;
      hi: number;
    }[];
  };
  for (const kind of ['full', 'missing', 'past', 'correlated', 'less'] as const)
    it(`position and range ends: ${kind} cases`, () => {
      const some = fx.cases.filter((c) => c.kind === kind);
      expect(some.length).toBeGreaterThanOrEqual(6);
      for (const c of some) {
        const got = takeHeard(model, valuesOf(c), c.v_ln_s);
        expect(got.at).toBeCloseTo(c.at, 6);
        expect(got.lo).toBeCloseTo(c.lo, 6);
        expect(got.hi).toBeCloseTo(c.hi, 6);
      }
    });
});

describe('llrScorer and typicalLlr', () => {
  it('give the ratio scoreVector gives, NaN when less certain, with cues missing too', () => {
    const { center, scale } = model.standardisation;
    let less = 0;
    for (const c of cases) {
      const values = valuesOf(c);
      const r = scoreVector(model, values, c.v_ln_s);
      const x = model.cues.map(
        (q, i) => (values[q as M3Cue] - center[i]) / scale[i],
      );
      const got = llrScorer(model, values, c.v_ln_s)(x);
      if (r.lessCertain) {
        less++;
        expect(got).toBeNaN();
      } else expect(got).toBeCloseTo(r.llr, 8);
    }
    expect(less).toBeGreaterThan(0);
  });
  it('are positive for both sides', () => {
    for (const c of cases) {
      const values = valuesOf(c);
      if (!Object.values(values).some(Number.isFinite)) continue;
      const t = typicalLlr(model, values, c.v_ln_s);
      expect(t.F).toBeGreaterThan(0);
      expect(t.M).toBeGreaterThan(0);
    }
  });
});

describe('the words for a range', () => {
  it('say "ambiguous", never "middle", wherever the bar lies', () => {
    const points = [-1.6, -1.1, -0.5, -0.2, 0, 0.2, 0.5, 1.1, 1.6];
    const said = points.flatMap((lo) =>
      points
        .filter((hi) => hi >= lo)
        .flatMap((hi) => [
          rangeTitle({ lo, hi, at: (lo + hi) / 2 }),
          rangeText({ lo, hi }),
          takeText({ lo, hi, at: (lo + hi) / 2 }),
        ]),
    );
    expect(said.join('\n')).toMatch(/ambiguous/i);
    expect(said.join('\n')).not.toMatch(/middle|in between|either/i);
  });
});
