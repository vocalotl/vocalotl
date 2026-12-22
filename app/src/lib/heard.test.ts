import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { heardOf, heardText, inBetween, spanText, takeSpan } from './heard';
import {
  bandOf,
  bandScorer,
  scoreVector,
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
const valuesOf = (c: (typeof cases)[number]) =>
  Object.fromEntries(
    Object.entries(c.values).map(([k, v]) => [k, v ?? NaN]),
  ) as Record<M3Cue, number>;
const full = cases.filter(
  (c) => !c.less_certain && Object.values(c.values).every((v) => v !== null),
);
const middle = full.find((c) => c.p_true > 0.45 && c.p_true < 0.55)!;
const zero = model.cues.map(() => model.cues.map(() => 0));
// cholesky needs a positive diagonal: a variance too small to move any band
const only = (i: number, v: number) =>
  zero.map((r, a) => r.map((_, b) => (a !== b ? 0 : a === i ? v : 1e-18)));

describe('heard-as table', () => {
  // the last two: a Feminine and a Masculine voice that are not less certain
  const t = {
    band: [3, 2, 4, 4, 4, 0],
    less: [0, 0, 1, 1, 0, 0],
    lo: [2, 2, 4, -1, 4, 0],
    hi: [4, 2, 4, -1, 4, 0],
  };
  it('reads a voice, a less certain one and one the table does not have', () => {
    expect(heardOf(t, 0)).toEqual({ band: 3, lo: 2, hi: 4 });
    expect(heardOf(t, 2)).toBeNull();
    expect(heardOf(t, 3)).toBeNull();
    expect(heardOf(t, 9)).toBeUndefined();
    expect(heardOf(undefined, 0)).toBeUndefined();
  });
  it('counts only the three middle bands as heard in between, never a less certain voice', () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => inBetween(t, i))).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });
  it('says the band and the one-take span in words', () => {
    expect(heardText(heardOf(t, 0)!)).toBe(
      'Leans feminine, one take: either way to feminine',
    );
    expect(spanText(heardOf(t, 1)!)).toBe('one take: same');
    expect(heardText(null)).toBe('Less certain');
  });
});

describe('the reference table', () => {
  it('carries the out-of-fold result of every map voice, row for row', () => {
    const ref = json('app/public/data/reference.json');
    const file = json('data/heard/map_heard.v1.json');
    expect(ref.n).toBe(file.n);
    for (const k of ['band', 'less', 'lo', 'hi'] as const)
      expect(ref.heard[k]).toEqual(file[k]);
  });
});

describe('takeSpan (one take of your own recording)', () => {
  afterEach(() => vi.restoreAllMocks());
  it('is the band itself when takes do not differ, and the same every time', () => {
    for (const c of full.slice(0, 20)) {
      const r = scoreVector(model, valuesOf(c), c.v_ln_s);
      const span = takeSpan(model, valuesOf(c), c.v_ln_s, only(0, 1e-18));
      if (!r.lessCertain)
        expect(span).toEqual({
          lo: bandOf(r.pTrue, model.bands.cut_points),
          hi: bandOf(r.pTrue, model.bands.cut_points),
        });
    }
    expect(takeSpan(model, valuesOf(middle), middle.v_ln_s)).toEqual(
      takeSpan(model, valuesOf(middle), middle.v_ln_s),
    );
  });
  it('does not depend on chance or on the clock (a seeded draw)', () => {
    const span = () => takeSpan(model, valuesOf(middle), middle.v_ln_s);
    const first = span();
    expect(first!.lo).not.toBe(first!.hi);
    const no = () => {
      throw new Error('takeSpan must not read chance or the clock');
    };
    vi.spyOn(Math, 'random').mockImplementation(no);
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(no);
    vi.spyOn(Date, 'now').mockImplementation(no);
    vi.spyOn(performance, 'now').mockImplementation(no);
    expect(span()).toEqual(first);
  });
  it('widens with the frozen cross-session error', () => {
    const s = takeSpan(model, valuesOf(middle), middle.v_ln_s)!;
    expect(s.lo).toBeLessThan(2);
    expect(s.hi).toBeGreaterThan(2);
  });
  it("draws the error in the model's standardised units (5th to 95th percentile)", () => {
    const i = model.cues.indexOf('f0_med');
    const v = 0.04;
    const x = valuesOf(middle);
    const at = (z: number) =>
      bandOf(
        scoreVector(
          model,
          {
            ...x,
            f0_med:
              x.f0_med + z * Math.sqrt(v) * model.standardisation.scale[i],
          },
          middle.v_ln_s,
        ).pTrue,
        model.bands.cut_points,
      );
    const span = takeSpan(model, x, middle.v_ln_s, only(i, v))!;
    expect([span.lo, span.hi].sort()).toEqual([at(-1.645), at(1.645)].sort());
    expect(span.lo).not.toBe(span.hi);
  });
  it('leaves a missing cue missing and still draws a span', () => {
    const x = { ...valuesOf(middle), vdisp: NaN };
    expect(takeSpan(model, x, middle.v_ln_s)).not.toBeNull();
  });
});

describe('takeSpan against the Python reference (bench/mapheard/gen_heard_fixture.py, synthetic cues)', () => {
  const { cases: ref } = json('app/src/lib/heard_range.fixture.json') as {
    cases: {
      kind: 'edge' | 'correlated' | 'less';
      values: Record<M3Cue, number | null>;
      v_ln_s: number;
      lo: number;
      hi: number;
    }[];
  };
  // edge: a percentile close to a band step; correlated, less: the range would differ without the cues' correlations, or with
  // the less-certain draws kept
  for (const kind of ['edge', 'correlated', 'less'] as const)
    it(`lands on the same bands: ${kind} cases`, () => {
      const some = ref.filter((c) => c.kind === kind);
      expect(some.length).toBeGreaterThanOrEqual(8);
      const got = some.map((c) =>
        takeSpan(
          model,
          valuesOf(c as unknown as (typeof cases)[number]),
          c.v_ln_s,
        ),
      );
      expect(got).toEqual(some.map((c) => ({ lo: c.lo, hi: c.hi })));
    });
});

describe('bandScorer (the draws of takeSpan)', () => {
  it('gives the band scoreVector gives, -1 when less certain, with cues missing too', () => {
    const { center, scale } = model.standardisation;
    const seen = new Set<number>();
    for (const c of cases) {
      const values = valuesOf(c);
      const r = scoreVector(model, values, c.v_ln_s);
      const x = model.cues.map(
        (q, i) => (values[q as M3Cue] - center[i]) / scale[i],
      );
      const want = r.lessCertain ? -1 : bandOf(r.pTrue, model.bands.cut_points);
      seen.add(want);
      expect(bandScorer(model, values, c.v_ln_s)(x)).toBe(want);
    }
    expect(seen.size).toBe(6);
    expect(cases.some((c) => Object.values(c.values).includes(null))).toBe(
      true,
    );
  });
});
