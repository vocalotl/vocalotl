import { describe, expect, it } from 'vitest';
import { IDENTITY, makeScales, toScreen } from './mapgeom';
import {
  countInView,
  domainText,
  dotLook,
  dotPath,
  groupsFor,
  inGroup,
  linePath,
  mapKey,
  panCell,
  pitchTicks,
  plotBox,
  resonanceTicks,
  revealShift,
  stepVoice,
  tickText,
  tipPlace,
  viewportOf,
  ZOOM_STEP,
} from './mapplot';

const box = { w: 400, h: 300, l: 50, r: 10, t: 10, b: 40 };

describe('map plot: size and view', () => {
  it('is taller than wide on a phone, wider than tall on a wide screen, and never smaller than its floor', () => {
    expect(plotBox(390, false).h).toBe(429);
    expect(plotBox(800, false).h).toBe(528);
    expect(plotBox(200, false).h).toBe(300);
    expect(plotBox(2000, false).h).toBe(600);
    expect(plotBox(400, true)).toMatchObject({ h: 280, l: 46, b: 40, r: 10 });
    expect(plotBox(200, true).h).toBe(250);
  });
  it('counts the voices inside the plot, edges included', () => {
    const x = [50, 390, 391, 200];
    const y = [10, 260, 100, 261];
    expect(countInView([0, 1, 2, 3], x, y, IDENTITY, box)).toBe(2);
    expect(countInView([1], x, y, { k: 2, x: 0, y: 0 }, box)).toBe(0);
  });
  it('is the same set of voices as a check of each mark on the screen, at every zoom', () => {
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ids = Array.from({ length: 2000 }, (_, i) => i);
    const x = Float64Array.from(ids, () => rnd() * box.w);
    const y = Float64Array.from(ids, () => rnd() * box.h);
    for (const k of [1, 1.6, 2.56, 4, 12]) {
      const v = { k, x: -rnd() * box.w * (k - 1), y: -rnd() * box.h * (k - 1) };
      const seen = ids.filter((i) => {
        const [px, py] = toScreen(v, x[i], y[i]);
        return (
          px >= box.l &&
          px <= box.w - box.r &&
          py >= box.t &&
          py <= box.h - box.b
        );
      });
      expect(ids.filter((i) => countInView([i], x, y, v, box))).toEqual(seen);
      expect(countInView(ids, x, y, v, box)).toBe(seen.length);
    }
  });
  it('the viewport is the whole map at zoom 1 and half of it at zoom 2', () => {
    const whole = viewportOf(IDENTITY, box);
    expect(whole.x0).toBeCloseTo(0);
    expect(whole.x1).toBeCloseTo(1);
    const half = viewportOf({ k: 2, x: -box.l, y: -box.t }, box);
    expect(half.x0).toBeCloseTo(0);
    expect(half.x1).toBeCloseTo(0.5);
    expect(half.y1).toBeCloseTo(0.5);
  });
  it('a selection near an edge is brought 36 px inside; one in view stays', () => {
    expect(revealShift(IDENTITY, box, 200, 150)).toEqual([0, 0]);
    expect(revealShift(IDENTITY, box, 60, 255)).toEqual([26, -31]);
  });
});

describe('map plot: marks', () => {
  it('dots grow and turn full between zoom 1.8 and 2.3', () => {
    expect(dotLook(1)).toEqual({ full: 0, r: 2 });
    expect(dotLook(2.05).full).toBeCloseTo(0.5);
    expect(dotLook(4)).toEqual({ full: 1, r: 4.4 });
  });
  it('a group path holds the voices that can be seen in its pan cell only', () => {
    const at = { k: 1, cx: 0, cy: 0, r: 2, box };
    const count = (d: string) => d.split('M').length - 1;
    const x = [100, 5000, -900];
    const y = [100, 100, 100];
    expect(count(dotPath([0, 1, 2], x, y, 'circle', at))).toBe(1);
    expect(dotPath([], x, y, 'circle', at)).toBe('');
    const cx = panCell(-4800);
    expect(count(dotPath([0, 1, 2], x, y, 'triangle', { ...at, cx }))).toBe(1);
  });
  it('without labels every voice is of one group', () => {
    expect(groupsFor(false)).toHaveLength(1);
    expect(inGroup(groupsFor(false)[0], 'F')).toBe(true);
    const [f, m] = groupsFor(true);
    expect([inGroup(f, 'F'), inGroup(f, 'M'), inGroup(m, 'M')]).toEqual([
      true,
      false,
      true,
    ]);
  });
  it('a line of no points is empty', () => {
    expect(linePath([])).toBe('');
    expect(
      linePath([
        [1, 2],
        [3.14, 4],
      ]),
    ).toBe('M1.0 2.0L3.1 4.0');
  });
  it('a card goes to the other side of a mark near the right or lower edge', () => {
    const o = { width: 100, gap: 20, low: 0.7, up: 24, down: 28 };
    expect(tipPlace(100, 100, box, o)).toEqual({
      x: 100,
      y: 100,
      tx: '20px',
      ty: '-28px',
    });
    expect(tipPlace(350, 250, box, o)).toMatchObject({
      tx: 'calc(-100% - 20px)',
      ty: 'calc(-100% + 24px)',
    });
  });
});

describe('map plot: axes', () => {
  const ref = {
    n: 3,
    f0: [90, 180, 300],
    scale: [0.85, 1, 1.2],
    lo: [],
    hi: [],
    label: ['M', 'F', 'F'],
    corpus: [],
  };
  it('pitch labels never touch, and the preview names round values', () => {
    for (const w of [320, 640, 1200]) {
      const { x } = makeScales(ref, undefined, plotBox(w, false));
      const at = pitchTicks(x, w, false).map(x);
      expect(at.length).toBeGreaterThan(1);
      for (let i = 1; i < at.length; i++)
        expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(44);
    }
    const { x, y } = makeScales(ref, undefined, plotBox(400, true));
    expect(pitchTicks(x, 400, true)).toEqual([100, 200, 300]);
    expect(resonanceTicks(y, 400, true)).toEqual([0.8, 1, 1.2]);
  });
  it('writes ticks and the visible range short', () => {
    expect([100.4, 62.55, 1.004].map(tickText)).toEqual(['100', '62.5', '1']);
    expect(domainText([80, 300], [1.2, 0.8])).toBe(
      '80 to 300 Hz, resonance 80 to 120 %',
    );
  });
});

describe('map plot: keyboard', () => {
  const on = { interactive: true, hasUser: true, voiceSelected: true };
  const press = (key: string, o = {}, shiftKey = false) =>
    mapKey({ key, shiftKey }, { ...on, ...o });
  it('maps each key to one action', () => {
    expect(press('Escape')).toEqual({ do: 'close' });
    expect(press('Enter')).toEqual({ do: 'play' });
    expect(press('Home')).toEqual({ do: 'you' });
    expect(press('ArrowRight', {}, true)).toEqual({ do: 'step', by: 1 });
    expect(press('ArrowLeft')).toEqual({ do: 'pan', dx: 80, dy: 0 });
    expect(press('=')).toEqual({ do: 'zoom', by: ZOOM_STEP });
    expect(press('-')).toEqual({ do: 'zoom', by: 1 / ZOOM_STEP });
    expect(press('0')).toEqual({ do: 'reset' });
    expect(press('a')).toBeNull();
  });
  it('leaves out what is not there: no voice, no you, no zoom', () => {
    expect(press('Enter', { voiceSelected: false })).toBeNull();
    expect(press('Home', { hasUser: false })).toBeNull();
    expect(press('+', { interactive: false })).toBeNull();
    expect(press('ArrowLeft', { interactive: false }, true)).toEqual({
      do: 'step',
      by: -1,
    });
  });
  it('steps through the voices from the middle one and stops at the ends', () => {
    const order = [7, 3, 9];
    const at = (index: number) => ({ kind: 'ref' as const, index });
    expect(stepVoice(order, null, 1)).toBe(3);
    expect(stepVoice(order, { kind: 'you', index: 0 }, 1)).toBe(3);
    expect(stepVoice(order, at(3), 1)).toBe(9);
    expect(stepVoice(order, at(9), 1)).toBe(9);
    expect(stepVoice(order, at(7), -1)).toBe(7);
  });
});

describe('your diamond at the edge of a narrow plot', () => {
  // the halo reaches 16 px from the middle of the diamond
  const box = plotBox(230, true);
  const ref = {
    n: 2,
    f0: [100, 250],
    scale: [0.85, 1.2],
    label: ['M', 'F'],
    corpus: ['a', 'a'],
  } as never;
  for (const [edge, f0, scale] of [
    ['left', 40, 1],
    ['right', 460, 1],
    ['bottom', 180, 0.4],
    ['top', 180, 2.1],
  ] as const)
    it(`is whole at the ${edge}`, () => {
      const user = {
        f0,
        scale,
        ci: [scale, scale] as [number, number],
        f0Ci: [f0, f0] as [number, number],
      };
      const { x, y } = makeScales(ref, user, box);
      expect(x(f0) - box.l).toBeGreaterThanOrEqual(16);
      expect(box.w - box.r - x(f0)).toBeGreaterThanOrEqual(16);
      expect(y(scale) - box.t).toBeGreaterThanOrEqual(16);
      expect(box.h - box.b - y(scale)).toBeGreaterThanOrEqual(16);
    });
});
