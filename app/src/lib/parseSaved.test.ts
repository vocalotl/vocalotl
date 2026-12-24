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
    r.cues.f0MedianHz = NaN;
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
});
