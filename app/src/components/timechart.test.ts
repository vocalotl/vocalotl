import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/svelte';
import Activity from '@lucide/svelte/icons/activity';
import TimeChart from './TimeChart.svelte';
import { REASON_TEXT } from '../lib/quality';

afterEach(cleanup);

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 9, 1);
const pts = [null, 'noise', 'processing', null].map((why, i) => ({
  id: `s${i}`,
  t: T0 + i * DAY,
  v: 100,
  lo: null,
  hi: null,
  why,
}));

const chart = (selected: string | null) =>
  render(TimeChart, {
    props: {
      kind: 'pitch',
      title: 'Pitch',
      icon: Activity,
      sub: '',
      unit: 'Hz',
      digits: 0,
      pts: pts as never,
      domain: [T0 - DAY, T0 + 4 * DAY],
      baseline: null,
      target: null,
      selected,
      origin: null,
      tipOf: () => null,
      onopen: () => {},
    },
  }).container;

describe('rejected sessions on a time chart', () => {
  const labels = (c: HTMLElement) =>
    [...c.querySelectorAll('[data-testid="hollow-label-pitch"]')].map(
      (e) => e.textContent,
    );
  const said = (c: HTMLElement) =>
    c.querySelector('[role="group"]')!.getAttribute('aria-label')!;

  it('one label: the selected point, else the latest', () => {
    expect(labels(chart(null))).toEqual([REASON_TEXT.processing]);
    cleanup();
    expect(labels(chart('s1'))).toEqual([REASON_TEXT.noise]);
    cleanup();
    expect(labels(chart('s0'))).toEqual([REASON_TEXT.processing]);
  });

  it('every reason is in the accessible text, once', () => {
    for (const selected of [null, 's1', 's2']) {
      const text = said(chart(selected));
      for (const why of [REASON_TEXT.noise, REASON_TEXT.processing])
        expect(text.split(`Not compared: ${why}`), why).toHaveLength(2);
      cleanup();
    }
  });
});
