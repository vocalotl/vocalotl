import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import LiveDots from './LiveDots.svelte';
import LiveLane from './LiveLane.svelte';
import { dotTarget, type DotTarget } from '../lib/livedots';

const start: DotTarget = { ref: 0, start: true, band: null, shade: 'above' };
const circles = (c: Element) => [...c.querySelectorAll('[data-dot=on]')];

describe('resonance dots', () => {
  it('draws one dot per vowel on the trace time axis: higher is brighter, older smaller and paler; no line, no number', () => {
    const { container } = render(LiveDots, {
      props: {
        dots: [
          { t: 3, v: -0.05 },
          { t: 9, v: 0.05 },
          { t: 14, v: 0 },
        ],
        from: 200,
        target: start,
      },
    });
    // the window is 2 s to 12 s: the dot at 14 s is not in it
    const [a, b] = circles(container);
    expect(circles(container)).toHaveLength(2);
    const n = (e: Element, k: string) => Number(e.getAttribute(k));
    expect(n(a, 'cx')).toBeCloseTo(34 + 0.1 * (340 - 44), 6);
    expect(n(b, 'cy')).toBeLessThan(n(a, 'cy'));
    expect(n(a, 'r')).toBeLessThan(n(b, 'r'));
    expect(n(a, 'fill-opacity')).toBeLessThan(n(b, 'fill-opacity'));
    expect(n(a, 'fill-opacity')).toBeGreaterThanOrEqual(0.5);
    // the only line is the start line
    expect(container.querySelectorAll('line:not(pattern line)')).toHaveLength(
      1,
    );
    expect(container.querySelector('polyline')).toBeNull();
    expect(
      [...container.querySelectorAll('text')].map((t) => t.textContent),
    ).toEqual(['Start']);
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Resonance, last 10 seconds: 2 vowels, 1 brighter than your start.',
    );
  });
  it('a value off the scale is an open arrow at the edge', () => {
    const { container } = render(LiveDots, {
      props: {
        dots: [
          { t: 1, v: 0.6 },
          { t: 2, v: -0.6 },
        ],
        target: start,
      },
    });
    const arrows = container.querySelectorAll('path[data-dot=off]');
    expect(arrows).toHaveLength(2);
    expect(arrows[0].getAttribute('fill')).toBe('none');
  });
  it('a preset has its band and no start line; no start value has no start line', () => {
    const { container } = render(LiveDots, {
      props: {
        target: dotTarget({ kind: 'preset', id: 'fem' }, null, 0.96),
      },
    });
    expect(container.querySelector('[data-testid=dot-band]')).not.toBeNull();
    expect(container.querySelector('[data-testid=dot-start]')).toBeNull();
    const bare = render(LiveDots, {
      props: {
        target: dotTarget({ kind: 'none' }, null, null),
      },
    }).container;
    expect(bare.querySelector('[data-testid=dot-start]')).toBeNull();
    expect(bare.textContent).not.toContain('Start');
  });
  it('before Start says what a dot is; silence is hatched', () => {
    const { container } = render(LiveDots, {
      props: { target: start, ready: true },
    });
    expect(container.textContent).toContain('Each vowel is a dot');
    expect(container.querySelector('[data-testid=dot-gap]')).toBeNull();
    const silent = render(LiveDots, { props: { target: start, gapFrom: 8 } })
      .container;
    expect(silent.querySelector('[data-testid=dot-gap]')).not.toBeNull();
  });
  it('the lane says Brighter, or Needs words, and nothing else', () => {
    const dots = { target: start };
    const a = render(LiveLane, { id: 'resonance', dots });
    expect(a.container.querySelector('.hd')!.textContent!.trim()).toMatch(
      /^Resonance\s*Brighter$/,
    );
    a.unmount();
    render(LiveLane, { id: 'resonance', dots, needsWords: true });
    expect(screen.getByTestId('lane-pill-resonance')).toHaveTextContent(
      'Needs words',
    );
    expect(screen.queryByText('Brighter')).toBeNull();
  });
});
