// Dates as the app shows them, in the browser's locale: "3 Nov", with the weekday "Mon 3 Nov", with the year "3 Nov 2025".
type When = string | number | Date;

export function dateText(
  t: When,
  o: { weekday?: boolean; year?: 'always' | 'if-not-this-year' } = {},
): string {
  const d = new Date(t);
  const year =
    o.year === 'always' ||
    (o.year === 'if-not-this-year' &&
      d.getFullYear() !== new Date().getFullYear());
  return d.toLocaleDateString(undefined, {
    ...(o.weekday ? { weekday: 'short' } : {}),
    day: 'numeric',
    month: 'short',
    ...(year ? { year: 'numeric' } : {}),
  });
}

/// "Mon 3 Nov", and the year when it is not this year: the date of a session in lists and cards.
export const sessionDay = (t: When) =>
  dateText(t, { weekday: true, year: 'if-not-this-year' });

export const timeOfDay = (t: When) =>
  new Date(t).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });

/// How many calendar days before `now` a moment was, in words: "today", "yesterday", "5 days ago".
export function agoText(t: When, now = new Date()): string {
  const midnight = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const n = Math.round((midnight(now) - midnight(new Date(t))) / 86400000);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}
