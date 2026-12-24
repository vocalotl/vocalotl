// The published middle half of "Heard as" (q1, q3 of data/app/voices.json): the contract the app reads, on a fixture.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { heardOf } from './heard';
import { parseVoices } from './reference';

const file = () =>
  JSON.parse(
    readFileSync(resolve(process.cwd(), '../data/app/voices.json'), 'utf8'),
  );
type File = ReturnType<typeof file>;

/** The committed file with a made-up middle half for every voice that has a range. */
function withMiddle(): File {
  const f = file();
  const half = (share: number) =>
    f.heard.lo.map((lo: number | null, i: number) =>
      lo === null ? null : lo + (f.heard.hi[i] - lo) * share,
    );
  f.heard.q1 = half(0.3);
  f.heard.q3 = half(0.7);
  return f;
}

describe('the middle half of a map voice', () => {
  it('is read where published', () => {
    const f = withMiddle();
    const h = heardOf(parseVoices(f).heard, 0)!;
    expect(h.mid).toEqual({ lo: f.heard.q1[0], hi: f.heard.q3[0] });
  });
  it('is refused as one column, or for part of a voice', () => {
    const one = withMiddle();
    delete one.heard.q3;
    expect(() => parseVoices(one)).toThrow('heard');
    const part = withMiddle();
    part.heard.q1[0] = null;
    expect(() => parseVoices(part)).toThrow('partly');
  });
});
