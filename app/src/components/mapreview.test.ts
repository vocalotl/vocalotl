// The voice panel's pictures put every mark where its number says, and draw each shape from its own curve.
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import shapes from '../../../data/app/shapes.json';
import MapInspector from './MapInspector.svelte';
import { toModel } from '../lib/measures';
import type { M3Cue } from '../lib/m3';
import { oneTakeSd } from '../lib/voiceRange';

const WIDTH = 600;
const VALUES: Record<string, number[]> = {
  f0_med: [110, 160, 225],
  f0_p90: [150, 220, 300],
  f0_sd: [1.6, 3, 4.5],
  ln_s: [0.92, 1.01, 1.12],
  f2n: [-0.08, 0, 0.08],
  ln_speak: [4600, 5600, 6600],
  vdisp: [0.32, 0.39, 0.46],
};
const ref = {
  n: 3,
  f0: VALUES.f0_med,
  scale: VALUES.ln_s,
  lo: [],
  hi: [],
  label: ['M', 'F', 'F'],
  corpus: ['VCTK', 'VCTK', 'VCTK'],
  clip: ['c0', 'c1', 'c2'],
  dur: [4, 4, 4],
  values: VALUES,
};
const NAMES: [string, M3Cue][] = [
  ['Pitch', 'f0_med'],
  ['Resonance', 'ln_s'],
  ['Upper pitch', 'f0_p90'],
  ['Vowel brightness', 'f2n'],
  ['“s” brightness', 'ln_speak'],
  ['Pitch variation', 'f0_sd'],
  ['Vowel spread', 'vdisp'],
];
const open = (i: number, labels = true) =>
  render(MapInspector, {
    reference: ref,
    selected: { kind: 'ref' as const, index: i },
    sheet: false,
    onclose: () => {},
    onpick: () => {},
    labels,
  });
const row = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name}\\s*:`) });
const curvesOf = (id: M3Cue) =>
  (
    shapes.measurements as unknown as Record<
      string,
      { axis: number[]; F: number[]; M: number[]; all: number[] }
    >
  )[id];
const num = (el: Element, a: string) => Number(el.getAttribute(a));

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => WIDTH,
  });
});
afterEach(() => {
  delete (HTMLElement.prototype as unknown as Record<string, unknown>)
    .clientWidth;
  vi.restoreAllMocks();
});

async function showAll() {
  const more = screen.queryByRole('button', { name: 'More measurements' });
  if (more) await fireEvent.click(more);
}

describe('the drawn marks', () => {
  for (const i of [0, 1, 2])
    it(`voice ${i}: the mark and both ends of every range stand at their values`, async () => {
      open(i);
      await showAll();
      let ends = 0;
      for (const [name, id] of NAMES) {
        const [a0, a1] = curvesOf(id).axis;
        const px = (x: number) => ((x - a0) / (a1 - a0)) * WIDTH;
        const x = toModel(id, VALUES[id][i]);
        const r = row(name);
        const hole = within(r).getByTestId('range-at');
        const usual = within(r).getByTestId('range-usual');
        expect(num(hole, 'cx'), `${name} mark`).toBeCloseTo(
          Math.max(4, Math.min(WIDTH - 4, px(x))),
          1,
        );
        const half = 1.6448536269514722 * oneTakeSd(id);
        // a range narrower than its own drawing keeps a least width: checked only where it is wider
        if (px(x + half) - px(x) > 12 && px(x) > 4 && px(x) < WIDTH - 4) {
          ends++;
          expect(num(usual, 'x'), `${name} low end`).toBeCloseTo(
            px(x - half),
            1,
          );
          expect(
            num(usual, 'x') + num(usual, 'width'),
            `${name} high end`,
          ).toBeCloseTo(px(x + half), 1);
        }
      }
      expect(ends).toBeGreaterThanOrEqual(5);
    });

  for (const labels of [true, false])
    it(`each outline comes from its own curve, labels ${labels ? 'on' : 'off'}`, async () => {
      open(0, labels);
      await showAll();
      const groups = labels
        ? ([
            ['male', 'M'],
            ['female', 'F'],
          ] as const)
        : ([['all', 'all']] as const);
      for (const [name, id] of NAMES) {
        const c = curvesOf(id);
        for (const full of [false, true]) {
          if (full) await fireEvent.click(row(name));
          const item = row(name).closest('li')!;
          const [base, tall] = full ? [66, 60] : [23, 21.5];
          for (const [group, key] of groups) {
            const d = item.querySelector(`path.line.${group}`)!;
            const points = d
              .getAttribute('d')!
              .slice(1)
              .split('L')
              .map((p) => p.split(' ').map(Number));
            expect(points, `${name} ${group}`).toEqual(
              c[key].map((z, n) => [
                Number(((n * WIDTH) / (c[key].length - 1)).toFixed(1)),
                Number((base - z * tall).toFixed(1)),
              ]),
            );
          }
        }
      }
    });
});

it('with labels off the grey shape is named over the closed list: "All voices"', () => {
  open(0, false);
  expect(screen.getAllByTestId('measure')[0]).toHaveTextContent('All voices');
});
