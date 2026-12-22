import { afterEach, describe, expect, it, vi } from 'vitest';
import { agoText, dateText, sessionDay, timeOfDay } from './dates';

const loc = (t: string, o: Intl.DateTimeFormatOptions) =>
  new Date(t).toLocaleDateString(undefined, o);

describe('dates', () => {
  afterEach(() => vi.useRealTimers());
  it('formats day and month, with weekday and year on request', () => {
    const t = '2026-11-03T10:00:00';
    expect(dateText(t)).toBe(loc(t, { day: 'numeric', month: 'short' }));
    expect(dateText(Date.parse(t), { weekday: true })).toBe(
      loc(t, { weekday: 'short', day: 'numeric', month: 'short' }),
    );
    expect(dateText(new Date(t), { year: 'always' })).toBe(
      loc(t, { day: 'numeric', month: 'short', year: 'numeric' }),
    );
  });
  it('a session day names the year only when it is not this year', () => {
    vi.useFakeTimers({
      now: new Date('2026-12-21T12:00:00'),
      toFake: ['Date'],
    });
    expect(sessionDay('2026-11-03T10:00:00')).toBe(
      loc('2026-11-03T10:00:00', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }),
    );
    expect(sessionDay('2025-11-03T10:00:00')).toBe(
      loc('2025-11-03T10:00:00', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    );
    expect(sessionDay('2025-11-03T10:00:00')).toContain('2025');
  });
  it('time of day is hours and minutes', () => {
    expect(timeOfDay('2026-11-03T09:05:00')).toBe(
      new Date('2026-11-03T09:05:00').toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
      }),
    );
  });
  it('counts calendar days, not 24 hours', () => {
    const now = new Date(2026, 11, 21, 0, 30);
    expect(agoText(new Date(2026, 11, 21, 0, 5), now)).toBe('today');
    expect(agoText(new Date(2026, 11, 20, 23, 50), now)).toBe('yesterday');
    expect(agoText(new Date(2026, 11, 16, 23, 0), now)).toBe('5 days ago');
    expect(agoText(new Date(2026, 11, 22), now)).toBe('today');
  });
});
