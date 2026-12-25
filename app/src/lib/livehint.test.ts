import { describe, expect, it } from 'vitest';
import { placeHint, type Box } from './livehint';

const WORDS = ['Speak', 'and', 'your', 'pitch', 'appears'];
/** 10 px a letter. */
const widthOf = (from: number, to: number) =>
  WORDS.slice(from, to).join(' ').length * 10;
const area = { l: 0, t: 0, r: 320, b: 200 };
const box = (l: number, t: number, r: number, b: number): Box => ({
  l,
  t,
  r,
  b,
});

describe('placeHint', () => {
  it('takes one line in the middle of a free plot', () => {
    expect(placeHint(WORDS, widthOf, 10, area, [])).toEqual({
      lines: ['Speak and your pitch appears'],
      y: 103.5,
      lineHeight: 14,
    });
  });
  it('moves off a line that would cross it', () => {
    const at = placeHint(WORDS, widthOf, 10, area, [box(0, 98, 320, 102)])!;
    expect(at.lines).toHaveLength(1);
    expect(at.y - 10 >= 102 || at.y + 3 <= 98).toBe(true);
  });
  it('wraps to end before labels that stand at every height', () => {
    const names = [box(200, 0, 320, 200)];
    expect(placeHint(WORDS, widthOf, 10, area, names)!.lines).toEqual([
      'Speak and your pitch',
      'appears',
    ]);
  });
  it('gives no place rather than one that is crossed', () => {
    expect(placeHint(WORDS, widthOf, 10, area, [area])).toBeNull();
    expect(placeHint(WORDS, widthOf, 10, { ...area, r: 40 }, [])).toBeNull();
  });
});
