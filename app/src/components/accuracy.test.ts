// "How accurate is it?": no figure is typed in a page. Every number on every page is compared, in order, with its source,
// with data/app/evidence.json changed under the pages (each digit moved up by one), so a typed copy of a figure would
// show. That the file matches the results files is data/evidence/build.py --check.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/svelte';
import Accuracy from './Accuracy.svelte';
import { accuracyHref, figures, PAGES, type Page } from '../lib/accuracy';
import { MEASURES } from '../lib/measures';
import { GROUPS } from '../lib/references';
import { router } from '../lib/router.svelte';

vi.mock('../../../data/app/evidence.json', async (original) => {
  const move = (x: unknown): unknown => {
    if (typeof x === 'string')
      return x.replace(/\d/g, (d) => String((Number(d) + 1) % 10));
    if (typeof x === 'number') return Number(move(String(x)));
    if (Array.isArray(x)) return x.map(move);
    if (x && typeof x === 'object')
      return Object.fromEntries(
        Object.entries(x).map(([k, v]) => [k, move(v)]),
      );
    return x;
  };
  return { default: move((await original<{ default: object }>()).default) };
});

afterEach(cleanup);

function page(p: Page) {
  router.hash = accuracyHref(p);
  return render(Accuracy).container.querySelector<HTMLElement>('.acc')!;
}
const NUMBER = /\d+(?:,\d{3})*(?:\.\d+)?/g;
const numbers = (...parts: (string | number)[]) =>
  parts.flatMap(
    (p) =>
      (typeof p === 'number' ? p.toLocaleString('en-US') : p).match(NUMBER) ??
      [],
  );
const noise = (id: 'f0_med' | 'ln_s' | 'weight' | 'breath') =>
  MEASURES[id].noise.value.toFixed(1);

const { heard, changes, pitch, resonance, weight, live, dates } = figures;
const [low, weak, high] = heard.pitch_bands;
const praat = pitch.praat;
/** The numbers of a ruler's scale: layout, not a figure. */
const scale = (max: string) => [`${max}0`, max];
const EXPECTED: Record<Exclude<Page, 'references'>, string[]> = {
  overview: numbers(
    heard.match_pct,
    weak.from_hz!,
    weak.to_hz!,
    praat.within_in_20,
    '20',
    praat.within_st,
    resonance.clear_error_pct,
    noise('weight'),
    noise('breath'),
    live.pitch_close_pct,
  ),
  'heard-as': numbers(
    heard.match_pct,
    weak.from_hz!,
    weak.to_hz!,
    low.to_hz!,
    low.gap_points,
    weak.from_hz!,
    weak.to_hz!,
    weak.gap_points,
    high.from_hz!,
    high.gap_points,
    heard.listeners.voices,
    '1 0',
    heard.listeners.all,
    heard.listeners.male,
    heard.listeners.female,
    heard.one_reading_near_middle_in_10,
    '10',
    dates.main_test,
    dates.one_reading,
    heard.test_voices,
    heard.pitch_voices,
    heard.one_reading_voices,
    heard.ears_match_over_in_10,
    '10',
    'Gelfer and Bennett 2013, Hillenbrand and Clark 2009',
  ),
  pitch: numbers(
    praat.within_in_20,
    '20',
    praat.within_st,
    ...scale('6'),
    praat.within_in_20,
    '20',
    praat.low_st,
    praat.high_st,
    noise('f0_med'),
    ...scale('6'),
    changes.other_device_st,
    changes.other_device_people,
    dates.praat,
    dates.repeat_recordings,
    praat.voices,
    changes.people,
  ),
  resonance: numbers(
    resonance.clear_error_pct,
    resonance.clear_error_pct,
    resonance.phone_error_pct,
    noise('ln_s'),
    ...scale('10'),
    dates.computer_voices,
    dates.repeat_recordings,
    resonance.computer_voices,
    changes.people,
  ),
  'weight-and-breathiness': numbers(
    noise('weight'),
    ...scale('6'),
    noise('breath'),
    ...scale('6'),
    dates.repeat_voice_quality,
    dates.comparing_people,
    weight.weight_people,
    weight.breath_people,
    weight.compared_people,
    'Iseli and Alwan 2004, Hillenbrand and Houde 1996',
  ),
  live: numbers(
    live.pitch_close_pct,
    live.line_quiet_pct,
    live.line_loud_pct,
    live.breath_steady_pct,
    live.breath_off_db,
    live.breath_steady_pct,
    live.breath_talker_pct,
    live.breath_coming_going_pct,
    dates.live_pitch,
    dates.live_breathiness,
    live.pitch_people,
    live.breath_people,
  ),
};

describe('accuracy pages', () => {
  it.each(Object.keys(EXPECTED) as (keyof typeof EXPECTED)[])(
    'every number on %s is its source',
    (p) => {
      expect(numbers(page(p).textContent!)).toEqual(EXPECTED[p]);
    },
  );

  it('says how each figure was measured', () => {
    const text = (p: Page) => {
      const said = page(p).textContent!.replace(/\s+/g, ' ');
      cleanup();
      return said;
    };
    expect(text('live')).toContain('points on the live line, in quiet,');
    expect(text('overview')).toContain('our full measurement, in quiet.');
    expect(text('pitch')).toContain('from a small test of about ');
    expect(text('heard-as')).toMatch(
      /one short reading used [\d,]+ other voices/,
    );
    expect(text('weight-and-breathiness')).toMatch(
      /Comparing people: at least \d+ people\./,
    );
  });

  it('names no project file, on any page', () => {
    for (const p of Object.keys(PAGES) as Page[]) {
      expect(page(p).textContent, p).not.toMatch(/\w\.(md|txt|jsonl?|py)\b/i);
      cleanup();
    }
  });

  it('lists every reference with its link, as checked in the design', () => {
    const design = fs.readFileSync(
      path.join(__dirname, '../../../docs/design/mockups/accuracy-2.html'),
      'utf8',
    );
    const refs = GROUPS.flatMap((g) => g.refs);
    const el = page('references');
    expect(el.querySelectorAll('.refs li')).toHaveLength(refs.length);
    expect(refs).toHaveLength(15);
    for (const r of refs) {
      expect(design).toContain(`'${r.cite}','${r.url}'`);
      const li = el.querySelector(`#ref-${r.id}`)!;
      expect(li.querySelector('a')!.getAttribute('href')).toBe(r.url);
      expect(li.querySelector('.cit')!.textContent!.trim()).toBe(
        r.cite.replace(/<\/?i>/g, ''),
      );
    }
  });
});
