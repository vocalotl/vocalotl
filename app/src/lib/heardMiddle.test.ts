// The middle half of "Heard as" (q1, q3 of data/app/voices.json) is read strictly: all four ends or none.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { heardOf } from './heard';
import { parseVoices } from './reference';

const file = () =>
  JSON.parse(
    readFileSync(resolve(process.cwd(), '../data/app/voices.json'), 'utf8'),
  );

describe('the middle half of a map voice', () => {
  it('is read with the ends', () => {
    const f = file();
    expect(heardOf(parseVoices(f).heard, 0)!.mid).toEqual({
      lo: f.heard.q1[0],
      hi: f.heard.q3[0],
    });
  });
  it('is refused without a column, or for part of a voice', () => {
    const one = file();
    delete one.heard.q3;
    expect(() => parseVoices(one)).toThrow('heard');
    const part = file();
    part.heard.q1[0] = null;
    expect(() => parseVoices(part)).toThrow('partly');
  });
});
