import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { heardOf, partOf, rangeTitle, share, takeSpan } from './heard';
import type { M3Cue, M3Model } from './m3';
import { CUE_IDS, MEASURES, toModel } from './measures';
import { parseVoices } from './reference';
import {
  difference,
  panelRows,
  shownNumber,
  voiceValues,
  wordFor,
  yourValues,
} from './voicePanel';
import { WIDENING, oneTakeSd, spreadOf } from './voiceRange';

import shapes from '../../../data/app/shapes.json';

const json = (p: string) =>
  JSON.parse(readFileSync(resolve(process.cwd(), '..', p), 'utf8'));
const file = json('data/app/voices.json');
const ref = parseVoices(json('data/app/voices.json'));
const model = json('bench/m3/m3_model.json') as M3Model;
const sigma = json('data/app/constants.json').take_error as number[][];
const all = [...Array(ref.n).keys()];

/** Written out here, apart from the module: the value of the file in the unit shown. */
const asShown = (id: M3Cue, v: number) =>
  id === 'ln_s' ? v * 100 : id === 'ln_speak' ? v / 1000 : v;

describe('a map voice’s panel rows', () => {
  const blanked = all.filter((i) => file.values.ln_speak[i] === null);
  const sample = all.filter((i) => i % 137 === 0);

  it('has all seven values of data/app/voices.json, for a sample and every voice with a blank', () => {
    expect(blanked.length).toBeGreaterThan(0);
    for (const i of [...sample, ...blanked]) {
      const rows = panelRows(ref, i);
      expect(rows.map((r) => r.id)).toEqual(CUE_IDS);
      for (const r of rows) {
        const raw = file.values[r.id][i] as number | null;
        if (raw === null) {
          expect([r.text, r.word, r.voice, r.diff]).toEqual([
            null,
            null,
            null,
            null,
          ]);
          continue;
        }
        const want = asShown(r.id, raw);
        const d = MEASURES[r.id].decimals;
        expect(shownNumber(r.id, raw)).toBeCloseTo(
          d ? Number(want.toFixed(d)) : Math.round(want),
          9,
        );
        expect(r.text).toContain(
          Math.abs(d ? want : Math.round(want)).toFixed(d),
        );
        expect(r.text?.endsWith(MEASURES[r.id].unit)).toBe(true);
        expect(r.voice!.at).toBeCloseTo(want, 6);
      }
    }
  });
});

describe('one take’s range', () => {
  it('comes from the frozen one-take error: the usual range holds 9 in 10, the middle half 1 in 2', () => {
    expect(WIDENING).toBe(1);
    CUE_IDS.forEach((id, i) =>
      expect(oneTakeSd(id)).toBeCloseTo(
        Math.sqrt(sigma[i][i]) * model.standardisation.scale[i],
        12,
      ),
    );
    const s = spreadOf('f0_med', 200)!;
    const st = (hz: number) => 12 * Math.log2(hz / 100);
    expect((st(s.usual[1]) - st(200)) / oneTakeSd('f0_med')).toBeCloseTo(
      1.6449,
      3,
    );
    expect((st(200) - st(s.middle[0])) / oneTakeSd('f0_med')).toBeCloseTo(
      0.6745,
      3,
    );
    // even in the model's units, so not even in hertz
    expect(s.usual[1] - 200).toBeGreaterThan(200 - s.usual[0]);
    expect(spreadOf('f0_med', 200, 2)!.usual[1]).toBeGreaterThan(s.usual[1]);
    expect(spreadOf('ln_speak', null)).toBeNull();
  });

  it('is in order around the value for every voice and measurement', () => {
    for (const i of all)
      for (const r of panelRows(ref, i)) {
        if (!r.voice) continue;
        const { at, middle, usual } = r.voice;
        const ends = [usual[0], middle[0], at, middle[1], usual[1]];
        expect(ends).toEqual([...ends].sort((a, b) => a - b));
      }
  });

  it('of "Heard as" is wider with more widening and holds its middle half', () => {
    const values = Object.fromEntries(
      CUE_IDS.map((id) => [id, toModel(id, voiceValues(ref, 0)[id] as number)]),
    ) as Record<M3Cue, number>;
    const one = takeSpan(model, values, 0)!;
    const two = takeSpan(model, values, 0, sigma, 2)!;
    expect(two.hi - two.lo).toBeGreaterThan(one.hi - one.lo);
    expect(one.mid.lo).toBeGreaterThan(one.lo);
    expect(one.mid.hi).toBeLessThan(one.hi);
  });
});

describe('words and drawing of "Heard as"', () => {
  const NAMED: Record<string, number[]> = {
    'May sound masculine': [-1],
    'Masculine to ambiguous': [-1, 0],
    Ambiguous: [0],
    'Ambiguous to feminine': [0, 1],
    'May sound feminine': [1],
  };
  it('agree for every map voice: the words name the parts the drawn range covers', () => {
    let allThree = 0;
    const wrong: string[] = [];
    for (const i of all) {
      const h = heardOf(ref.heard, i);
      if (!h) continue;
      const title = rangeTitle(h);
      if (title === 'Wide range') {
        expect(share(h)).toBeGreaterThanOrEqual(50);
        continue;
      }
      const covered = [-1, 0, 1].filter(
        (p) => p >= partOf(h.lo) && p <= partOf(h.hi),
      );
      let want = covered;
      if (covered.length === 3) {
        allThree++;
        want = { [-1]: [-1, 0], 0: [0], 1: [0, 1] }[partOf(h.at)]!;
      }
      if (String(NAMED[title]) !== String(want)) wrong.push(`${i} ${title}`);
    }
    expect(wrong).toEqual([]);
    expect(allThree).toBeGreaterThan(0);
  });
});

describe('your values and the difference', () => {
  const cues = {
    f0MedianHz: 148.4,
    f0P90Hz: 186,
    f0SdSt: 3.1,
    f0VoicedSeconds: 8,
    scale: 0.97,
    scaleCi: [0.95, 0.99],
    f2NormMedian: -0.03,
    sPeakHzMedian: 5400,
    vowelDispersion: 0.36,
  } as unknown as Parameters<typeof yourValues>[0]['cues'];

  it('takes every value from your result, and leaves out what cannot be measured by it', () => {
    expect(Object.values(yourValues({ cues }).values)).toEqual([
      148.4, 186, 3.1, 0.97, -0.03, 5400, 0.36,
    ]);
    const rejected = yourValues({
      cues,
      quality: { excluded: { scale: 'noise' }, notes: [] },
    });
    expect(rejected.rejected).toEqual(['ln_s']);
    expect(rejected.values.ln_s).toBeNull();
    expect(rejected.values.f0_med).toBe(148.4);
    const rows = panelRows(ref, 0, rejected);
    expect(rows.map((r) => r.youRejected)).toEqual(
      CUE_IDS.map((id) => id === 'ln_s'),
    );
    expect(rows[3]).toMatchObject({ id: 'ln_s', you: null, diff: null });
    const cut = yourValues({
      cues,
      checks: {
        findings: [
          { id: 'bandlimit', status: 'suspect', value: 4000 } as never,
        ],
      },
    });
    expect([cut.rejected, cut.values.ln_speak]).toEqual([['ln_speak'], null]);
    const short = yourValues({
      cues: { ...cues, f0VoicedSeconds: 1.9 },
    }).values;
    expect([short.f0_med, short.f0_p90, short.f0_sd]).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('is signed, in the unit shown, from the shown numbers', () => {
    // 192.4 and 147.6 show as 192 and 148
    expect(difference('f0_med', 192.4, 147.6)).toEqual({
      n: 44,
      text: '+44 Hz',
      spoken: '44 hertz higher than you',
    });
    expect(difference('ln_s', 0.97, 0.97)).toEqual({
      n: 0,
      text: '±0 %',
      spoken: 'the same as you',
    });
    expect(difference('ln_s', 1.07, 0.97)).toMatchObject({
      text: '+10 %',
      spoken: '10 points brighter than you',
    });
    expect(difference('ln_speak', 3200, 5400)).toMatchObject({
      text: '−2.2 kHz',
      spoken: '2.2 kilohertz darker than you',
    });
    expect(difference('f0_sd', 3.14, 3.06)).toMatchObject({ text: '±0 st' });
    expect(difference('f2n', 0.06, -0.03)).toMatchObject({
      text: '',
      spoken: 'brighter than you',
    });
    expect(difference('vdisp', 0.36, 0.36)!.spoken).toBe('the same as you');
    expect(difference('f0_med', 192, null)).toBeNull();
  });

  it('puts a measurement without a unit in words against the middle map voice', () => {
    const sorted = [...(file.values.f2n as number[])].sort((a, b) => a - b);
    const med = (sorted[ref.n / 2 - 1] + sorted[ref.n / 2]) / 2;
    expect(shapes.measurements.f2n.median.all).toBeCloseTo(med, 3);
    expect(wordFor('f2n', med)).toBe('About average');
    expect(wordFor('f2n', med + 0.2)).toBe('Brighter than most');
    expect(wordFor('vdisp', 0.05)).toBe('Narrower than most');
    expect(wordFor('f0_med', 200)).toBeNull();
  });
});
