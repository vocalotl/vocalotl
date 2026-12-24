import { describe, expect, it } from 'vitest';
import { parseSavedResult } from './parseSaved';
import { mkSession } from './testkit';

const result = () => mkSession('a', '2026-12-24T00:00:00Z').result;
/** Through a JSON file, as an export or Drive keeps it. */
const file = (v: unknown) => JSON.parse(JSON.stringify(v)) as never;

describe('a saved result', () => {
  it('reads as saved, and through a file', () => {
    expect(() => parseSavedResult(result())).not.toThrow();
    expect(() => parseSavedResult(file(result()))).not.toThrow();
  });
  it('keeps an empty number empty, stored as NaN or written as null', () => {
    const r = result();
    r.cues.f2NormMedian = NaN;
    r.passage.snrDb = null;
    expect(() => parseSavedResult(r)).not.toThrow();
    expect(() => parseSavedResult(file(r))).not.toThrow();
  });
  it('is refused without a measurement, the recording check, or the voice readings', () => {
    for (const drop of [
      'cues.f2NormMedian',
      'cues.sPeakHzMedian',
      'cues.vowelDispersion',
      'cues.f0MedianCi',
      'passage.snrDb',
      'passage.vowelTokens',
      'quality',
      'voice',
      'checks',
    ]) {
      const r = result() as unknown as Record<string, Record<string, unknown>>;
      const [a, b] = drop.split('.');
      if (b) delete r[a][b];
      else delete r[a];
      expect(() => parseSavedResult(r), drop).toThrow(drop);
    }
  });
  it('is refused with a field nothing wrote, or a number that is not one', () => {
    expect(() => parseSavedResult({ ...result(), extra: 1 } as never)).toThrow(
      /extra is unknown/,
    );
    const r = result();
    r.cues.scale = Infinity;
    expect(() => parseSavedResult(r)).toThrow(/cues.scale/);
  });
  it('is refused with a result no analysis can write', () => {
    type R = ReturnType<typeof result>;
    const cases: [string, (r: R) => void][] = [
      ['cues.f0MedianHz', (r) => (r.cues.f0MedianHz = NaN)],
      ['cues.f0P90Hz', (r) => (r.cues.f0P90Hz = NaN)],
      ['cues.f0SdSt', (r) => (r.cues.f0SdSt = NaN)],
      ['cues.f0MedianHz', (r) => (r.cues.f0MedianHz = 0)],
      ['cues.sPeakHzMedian', (r) => (r.cues.sPeakHzMedian = -1)],
      ['cues.scale', (r) => (r.cues.scale = 0)],
      ['cues.scaleCi', (r) => (r.cues.scaleCi = [1.1, 0.9])],
      ['cues.f0MedianCi', (r) => (r.cues.f0MedianCi = [200, 100])],
      [
        'findings[0].value',
        (r) =>
          (r.checks.findings = [
            { id: 'bandlimit', status: 'suspect', value: NaN, detail: '' },
          ]),
      ],
      ['passage.vowelTokens', (r) => (r.passage.vowelTokens += 1)],
    ];
    for (const [at, change] of cases) {
      const r = result();
      r.cues.f0VoicedSeconds = 20;
      change(r);
      expect(() => parseSavedResult(r), at).toThrow(at);
    }
  });
  it('keeps a recording with too little voice for a pitch', () => {
    const r = result();
    r.cues.f0VoicedSeconds = 1;
    r.cues.f0MedianHz = r.cues.f0P90Hz = r.cues.f0SdSt = NaN;
    r.cues.f0MedianCi = null;
    expect(() => parseSavedResult(r)).not.toThrow();
  });
});
