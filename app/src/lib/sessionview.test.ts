import { describe, expect, it } from 'vitest';
import { findingsToFlags } from './quality';
import {
  checkSummary,
  comparePair,
  placeOf,
  verdictGroups,
  type SessionPlace,
} from './sessionview';
import { mkSession } from './testkit';

const list = [3, 2, 1].map((d) =>
  mkSession(`s${d}`, `2026-12-0${d}T10:00:00Z`),
);
const at = (id: string) => placeOf(list, id) as SessionPlace;

describe('session page helpers', () => {
  it('a session knows its number and its neighbours', () => {
    expect(at('s2')).toMatchObject({ ordinal: 2, total: 3 });
    expect(at('s2').older?.id).toBe('s1');
    expect(at('s2').newer?.id).toBe('s3');
    expect(at('s1').older).toBeNull();
    expect(at('s3').newer).toBeNull();
    expect(placeOf(list, 'gone')).toBeNull();
  });
  it('an earlier session is compared with the latest, the latest with the one before', () => {
    const early = comparePair(at('s1'));
    expect([early?.from.id, early?.to.id, early?.other.id]).toEqual([
      's1',
      's3',
      's3',
    ]);
    const last = comparePair(at('s3'));
    expect([last?.from.id, last?.to.id, last?.other.id]).toEqual([
      's2',
      's3',
      's2',
    ]);
    const only = [list[0]];
    expect(comparePair(placeOf(only, 's3') as SessionPlace)).toBeNull();
  });
  it('counts what is fine and what needs a look; problems raise the count', () => {
    const s = mkSession('x', '2026-12-01T10:00:00Z');
    s.result.flags = findingsToFlags([
      { id: 'bandlimit', status: 'suspect', value: 4000, detail: '' },
    ]);
    const c = checkSummary(s);
    expect(c.attention).toBe(true);
    expect(c.notes).toBeGreaterThanOrEqual(1);
    expect(c.fine).toBeLessThan(c.tiles.length);
  });
  it('marks both groups only inside both ranges', () => {
    expect(verdictGroups('both')).toEqual(['female', 'male']);
    expect(verdictGroups('male')).toEqual(['male']);
    expect(verdictGroups('between')).toEqual([]);
  });
});
