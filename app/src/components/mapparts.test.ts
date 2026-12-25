import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import MapAxes from './MapAxes.svelte';
import MapChooser from './MapChooser.svelte';
import MapMark from './MapMark.svelte';
import MapTip, { type MapTipFacts } from './MapTip.svelte';
import MapTrail from './MapTrail.svelte';
import MapYou from './MapYou.svelte';

const box = { w: 400, h: 300, l: 50, r: 10, t: 10, b: 40 };
const view = { k: 1, x: 0, y: 0 };
const SVG = 'http://www.w3.org/2000/svg';

describe('MapAxes', () => {
  it('draws one line and one number per tick, as parts of an svg', async () => {
    const { container, rerender } = render(MapAxes, {
      box,
      x: (v: number) => v,
      y: (v: number) => v * 100,
      xTicks: [100, 200],
      yTicks: [1],
    });
    const lines = container.querySelectorAll('line');
    expect(lines).toHaveLength(3);
    expect(lines[0].namespaceURI).toBe(SVG);
    expect(container).toHaveTextContent('Pitch (Hz)');
    expect(container).toHaveTextContent('higher →');
    await rerender({ preview: true });
    expect(container).not.toHaveTextContent('Hz');
    expect(container).not.toHaveTextContent('higher →');
  });
});

describe('MapTrail', () => {
  const points = [
    { id: 's 1', f0: 180, scale: 1, date: '2026-12-01', x: 100, y: 100 },
    { f0: 190, scale: 1.02, x: 120, y: 90 },
  ];
  it('a stored session is a named link that shows its ring on focus', async () => {
    const { container } = render(MapTrail, { points, line: 'M0 0', view });
    const link = container.querySelector('a') as Element;
    expect(link).toHaveAttribute('href', '#/session/s%201');
    expect(link.getAttribute('aria-label')).toMatch(
      /^Your session of .+: 180 Hz, resonance 100 ?%\. Open session$/,
    );
    expect(container.querySelector('.ring')).toBeNull();
    await fireEvent.focus(link);
    expect(container.querySelector('.ring')).not.toBeNull();
    await fireEvent.blur(link);
    expect(container.querySelector('.ring')).toBeNull();
    expect(screen.getAllByTestId('past')).toHaveLength(2);
  });
  it('a preview has no links', () => {
    const { container } = render(MapTrail, {
      points,
      line: 'M0 0',
      view,
      preview: true,
    });
    expect(container.querySelector('a')).toBeNull();
  });
});

describe('MapYou and MapMark', () => {
  it('you are named, in a preview by the given label', async () => {
    const plot = { r: 600, t: 0, b: 400 };
    const { container, rerender } = render(MapYou, { x: 100, y: 200, plot });
    expect(screen.getByTestId('you')).toBeInTheDocument();
    expect(container).toHaveTextContent('You');
    await rerender({ preview: true, label: 'Dec 5' });
    expect(container).toHaveTextContent('Dec 5');
  });
  it('the words take the other side where they would cross an edge', async () => {
    const plot = { r: 300, t: 10, b: 200 };
    const at = (x: number, y: number, preview: boolean) => {
      const { container, unmount } = render(MapYou, {
        x,
        y,
        preview,
        label: 'Dec 5',
        plot,
      });
      const g = container.querySelector('[data-testid=you-words]')!;
      const [dx, dy] = g
        .getAttribute('transform')!
        .match(/-?[\d.]+/g)!
        .map(Number);
      const rect = g.querySelector('rect')!;
      const top = y + dy + Number(rect.getAttribute('y'));
      const out = {
        left: x + dx,
        right: x + dx + Number(rect.getAttribute('width')),
        top,
        bottom: top + Number(rect.getAttribute('height')),
      };
      unmount();
      return out;
    };
    for (const preview of [false, true])
      for (const x of [20, 298])
        for (const y of [12, 198]) {
          const box = at(x, y, preview);
          expect(box.right).toBeLessThanOrEqual(plot.r);
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.top).toBeGreaterThanOrEqual(plot.t);
          expect(box.bottom).toBeLessThanOrEqual(plot.b);
        }
    // with room, to the right: above the diamond on the map, below it in a preview
    expect(at(100, 100, false).left).toBeGreaterThan(100);
    expect(at(100, 100, false).bottom).toBeLessThan(100);
    expect(at(100, 100, true).top).toBeGreaterThan(100);
  });
  it('the ring is wider when selected, and you have no mark of your own in it', () => {
    const at = { x: 1, y: 2, shape: 'circle' as const, color: 'red' };
    const radius = (c: HTMLElement) =>
      Number(c.querySelector('circle.ring')?.getAttribute('r'));
    const hover = render(MapMark, { at, r: 4 });
    const sel = render(MapMark, { at, r: 4, selected: true });
    expect(radius(sel.container)).toBeGreaterThan(radius(hover.container));
    expect(hover.container.querySelectorAll('path')).toHaveLength(1);
    const you = render(MapMark, { at: { ...at, shape: 'you' as const }, r: 4 });
    expect(you.container.querySelector('path')).toBeNull();
  });
});

describe('MapTip', () => {
  const place = { x: 10, y: 20, tx: '22px', ty: '-28px' };
  const show = (tip: MapTipFacts) => render(MapTip, { tip, place }).container;
  it('says what is under the pointer, and is hidden from the accessibility tree', () => {
    const spot = show({ kind: 'spot', count: 3 });
    expect(spot).toHaveTextContent('3 voices at this spot');
    expect(spot.querySelector('.chart-tip')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    const voice = {
      kind: 'voice',
      group: 'Female',
      shape: 'circle',
      color: 'red',
      corpus: 'VCTK',
      numbers: ['200', '105 %'],
      clip: 'a 2.1 s clip',
    } satisfies MapTipFacts;
    expect(show(voice)).toHaveTextContent('Click to select · has a 2.1 s clip');
    expect(show({ ...voice, clip: '' })).not.toHaveTextContent('· has');
    expect(show({ kind: 'you', numbers: ['190', '99 %'] })).toHaveTextContent(
      /You\s*190 Hz · 99 %/,
    );
    expect(
      show({ kind: 'past', day: 'Tue', numbers: ['190', '99 %'] }),
    ).toHaveTextContent('Open session');
  });
});

describe('MapChooser', () => {
  it('starts on the first voice, picks by button and closes', async () => {
    const onpick = vi.fn();
    const onclose = vi.fn();
    const voice = (i: number) => ({
      i,
      shape: 'circle' as const,
      color: 'red',
      text: `${i} Hz`,
      about: 'VCTK',
    });
    render(MapChooser, {
      spot: { x: 390, y: 10 },
      box,
      voices: [voice(4), voice(7)],
      onpick,
      onclose,
    });
    const g = screen.getByRole('group', { name: '2 voices at this spot' });
    expect(g.style.left).toBe('160px');
    expect(screen.getByRole('button', { name: /^4 Hz/ })).toHaveFocus();
    await fireEvent.click(screen.getByRole('button', { name: /^7 Hz/ }));
    expect(onpick).toHaveBeenCalledWith(7);
    await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onclose).toHaveBeenCalledOnce();
  });
});
