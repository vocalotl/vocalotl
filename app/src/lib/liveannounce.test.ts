import { describe, expect, it } from 'vitest';
import { Announcer, GAP_MS, HOLD_MS, Settle } from './liveannounce';

describe('announcements', () => {
  it('say a status only after it has held 1.5 s', () => {
    const a = new Announcer();
    expect(a.update('In range', 0)).toBeNull();
    expect(a.update('In range', HOLD_MS - 1)).toBeNull();
    expect(a.update('In range', HOLD_MS)).toBe('In range');
  });
  it('never say the same thing twice in a row', () => {
    const a = new Announcer();
    a.update('In range', 0);
    expect(a.update('In range', 2000)).toBe('In range');
    expect(a.update('In range', 9000)).toBeNull();
  });
  it('a status that flips before it holds is never said', () => {
    const a = new Announcer();
    const said: (string | null)[] = [];
    for (let t = 0; t < 10_000; t += 200)
      said.push(a.update(t % 1000 < 500 ? 'Above' : 'In range', t));
    expect(said.every((s) => s === null)).toBe(true);
  });
  it('say at most one thing every 3 s', () => {
    const a = new Announcer();
    a.update('In range', 0);
    expect(a.update('In range', HOLD_MS)).toBe('In range');
    a.update('Above', HOLD_MS + 100);
    expect(a.update('Above', HOLD_MS + 100 + HOLD_MS)).toBeNull(); // held 1.5 s but only 1.6 s since the last
    expect(a.update('Above', HOLD_MS + GAP_MS)).toBe('Above');
  });
  it('say nothing for no status, and say a status again after another one', () => {
    const a = new Announcer();
    expect(a.update('', 0)).toBeNull();
    expect(a.update('', 5000)).toBeNull();
    a.update('In range', 6000);
    expect(a.update('In range', 8000)).toBe('In range');
    a.update('No voice', 8100);
    expect(a.update('No voice', 11_200)).toBe('No voice');
    a.update('In range', 11_300);
    expect(a.update('In range', 14_400)).toBe('In range');
  });
  it('reset forgets what was said', () => {
    const a = new Announcer();
    a.update('In range', 0);
    a.update('In range', 2000);
    a.reset();
    a.update('In range', 5000);
    expect(a.update('In range', 7000)).toBe('In range');
  });
});

describe('settling', () => {
  it('shows a new value only after it has held, so a pill does not flicker at a band edge', () => {
    const s = new Settle<string | null>(null, 300);
    expect(s.update('In range', 0)).toBeNull();
    expect(s.update('Above', 100)).toBeNull();
    expect(s.update('In range', 200)).toBeNull();
    expect(s.update('In range', 500)).toBe('In range');
    expect(s.update('Above', 600)).toBe('In range');
    expect(s.update('Above', 900)).toBe('Above');
  });
  it('reset forgets what was shown, so the next take starts empty', () => {
    const s = new Settle<string | null>(null, 300);
    s.update('Above', 0);
    expect(s.update('Above', 400)).toBe('Above');
    s.reset(null);
    expect(s.update('Above', 500)).toBeNull();
    expect(s.update('Above', 900)).toBe('Above');
  });

  it('what rides along with a status follows at once, and waits while another status has yet to hold', () => {
    const s = new Settle(
      { status: 'in', hz: 200 },
      300,
      (a, b) => a.status === b.status,
    );
    s.reset({ status: 'in', hz: 200 });
    expect(s.update({ status: 'in', hz: 210 }, 0).hz).toBe(210);
    expect(s.update({ status: 'below', hz: 160 }, 100)).toEqual({
      status: 'in',
      hz: 210,
    });
    expect(s.update({ status: 'below', hz: 150 }, 400)).toEqual({
      status: 'below',
      hz: 150,
    });
  });
});

describe('a reading at a band edge', () => {
  type Row = { state: 'none' | 'reading'; verdict?: 'usual' | 'higher' };
  const row = (verdict: 'usual' | 'higher'): Row => ({
    state: 'reading',
    verdict,
  });
  const settle = () =>
    new Settle<Row>(
      { state: 'none' },
      1000,
      (a, b) => a.state === b.state && a.verdict === b.verdict,
      (a, b) => a.state === b.state,
    );

  it('is shown a hold after it first came, however often its verdict changes meanwhile', () => {
    const s = settle();
    for (let t = 0; t < 1000; t += 200)
      expect(s.update(row(t % 400 ? 'higher' : 'usual'), t).state).toBe('none');
    expect(s.update(row('higher'), 1000)).toEqual(row('higher'));
  });

  it('then changes its verdict only once the new one has held', () => {
    const s = settle();
    s.update(row('usual'), 0);
    s.update(row('usual'), 1000);
    expect(s.update(row('higher'), 1200)).toEqual(row('usual'));
    expect(s.update(row('usual'), 1400)).toEqual(row('usual'));
    expect(s.update(row('higher'), 1600)).toEqual(row('usual'));
    expect(s.update(row('higher'), 2500)).toEqual(row('usual'));
    expect(s.update(row('higher'), 2600)).toEqual(row('higher'));
  });
});
