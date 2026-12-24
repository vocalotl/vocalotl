// The map voices: data/app/voices.json, built by data/reference/build.py from dev-fold speakers only (never the locked
// test fold). `parseVoices` accepts exactly that shape.
import type { HeardTable } from './heard';
import type { M3Cue } from './m3';
import { CUE_IDS, MEASURES } from './measures';

export interface Reference {
  n: number;
  f0: number[];
  scale: number[];
  label: string[];
  /** Corpus of each speaker (LibriSpeech or VCTK). */
  corpus: string[];
  /** Clip name of each speaker (file base name under clips/<format>/), '' when the speaker has none. */
  clip?: string[];
  /** Length in seconds of each speaker's clip, 0 when not recorded. */
  dur?: number[];
  /** How each voice may be heard (out of fold, from data/reference/heard.json). */
  heard?: HeardTable;
  /** All seven measurements in the units of your own result; null where one is left out. */
  values?: Record<M3Cue, (number | null)[]>;
}

/** The measurements a voice is placed by, never empty. */
const PLACING: M3Cue[] = ['f0_med', 'ln_s'];
/** A measurement may be empty where data/measures.json gives it a reason to be: a blank rule or a least evidence. */
const mayBeEmpty = (id: M3Cue) =>
  !PLACING.includes(id) && !!(MEASURES[id].blank || MEASURES[id].least);

function keys(o: unknown, want: readonly string[], what: string) {
  if (typeof o !== 'object' || o === null || Array.isArray(o))
    throw new Error(`voices: ${what} is not an object`);
  const got = Object.keys(o).sort().join(',');
  if (got !== [...want].sort().join(','))
    throw new Error(`voices: ${what} has the keys ${got}`);
  return o as Record<string, unknown>;
}

/** The file as the map's table. Anything but the exact shape throws. */
export function parseVoices(json: unknown): Reference {
  const file = keys(
    json,
    'schema,source,labels,n,label,corpus,clip,dur,values,heard'.split(','),
    'the file',
  );
  const n = file.n;
  if (file.schema !== 'vocalotl-voices/1' || !Number.isInteger(n))
    throw new Error('voices: unknown schema or count');
  const column = <T>(
    v: unknown,
    what: string,
    ok: (x: unknown) => boolean,
  ): T[] => {
    if (!Array.isArray(v) || v.length !== n || !v.every(ok))
      throw new Error(`voices: bad column ${what}`);
    return v as T[];
  };
  const text = (x: unknown) => typeof x === 'string';
  const num = (x: unknown) => Number.isFinite(x);
  const orEmpty = (x: unknown) => x === null || Number.isFinite(x);
  const values = keys(file.values, CUE_IDS, 'values');
  for (const id of CUE_IDS)
    column(values[id], id, mayBeEmpty(id) ? orEmpty : num);
  // The middle half (q1, q3) is there for every voice with a range, or the file has none at all.
  const middle =
    'q1' in (file.heard as object) || 'q3' in (file.heard as object);
  const ends = middle ? ['at', 'lo', 'hi', 'q1', 'q3'] : ['at', 'lo', 'hi'];
  const heard = keys(file.heard, ['less', ...ends], 'heard');
  column(heard.less, 'heard.less', (x) => x === 0 || x === 1);
  const columns = ends.map((k) => column(heard[k], `heard.${k}`, orEmpty));
  for (let i = 0; i < (n as number); i++)
    if (new Set(columns.map((c) => c[i] === null)).size > 1)
      throw new Error(`voices: heard of voice ${i} is only partly there`);
  const all = values as unknown as NonNullable<Reference['values']>;
  return {
    n: n as number,
    f0: all.f0_med as number[],
    scale: all.ln_s as number[],
    label: column(file.label, 'label', (x) => x === 'F' || x === 'M'),
    corpus: column(file.corpus, 'corpus', text),
    clip: column(file.clip, 'clip', text),
    dur: column(file.dur, 'dur', num),
    heard: heard as unknown as HeardTable,
    values: all,
  };
}

export async function loadReference(url: string): Promise<Reference> {
  const r = await fetch(url);
  if (!r.ok) throw new Error('reference table missing');
  return parseVoices(await r.json());
}

/// Share of reference speakers strictly below a value (0 to 1).
export function shareBelow(values: number[], x: number): number {
  return values.length
    ? values.filter((v) => v < x).length / values.length
    : NaN;
}

/// Share of the reference scale CIs that contain x or lie on both sides is not needed; the user's CI is shown instead.
export function describeShare(p: number): string {
  const pct = Math.round(p * 100);
  if (pct <= 0) return 'lower than all comparison voices';
  if (pct >= 100) return 'higher than all comparison voices';
  return `higher than about ${pct} out of 100 comparison voices`;
}

export interface Nearby {
  index: number;
  /** Distance in standardised log pitch and log scale (z-scores over the whole reference table). */
  dist: number;
}

/// The k comparison voices with a clip nearest to a point, by Euclidean distance in standardised ln(F0) and ln(s):
/// each axis is divided by its standard deviation over the reference table, so one unit is one spread on either axis.
/// Ties go to the lower table index, so the list is deterministic.
export function nearestVoices(
  ref: Reference,
  f0: number,
  scale: number,
  k = 5,
): Nearby[] {
  if (!ref.n || !ref.clip || !(f0 > 0)) return [];
  // no resonance (NaN, `resonanceOf`): nearest by pitch alone
  const byPitch = !(scale > 0);
  const lf = ref.f0.map(Math.log);
  const ls = ref.scale.map(Math.log);
  const stat = (v: number[]) => {
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
    return { m, sd: sd || 1 };
  };
  const a = stat(lf);
  const b = stat(ls);
  const x = (Math.log(f0) - a.m) / a.sd;
  const y = byPitch ? 0 : (Math.log(scale) - b.m) / b.sd;
  const out: Nearby[] = [];
  for (let i = 0; i < ref.n; i++) {
    if (!ref.clip[i]) continue;
    out.push({
      index: i,
      dist: Math.hypot(
        (lf[i] - a.m) / a.sd - x,
        byPitch ? 0 : (ls[i] - b.m) / b.sd - y,
      ),
    });
  }
  return out.sort((p, q) => p.dist - q.dist || p.index - q.index).slice(0, k);
}
