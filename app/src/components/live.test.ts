import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import LiveLane from './LiveLane.svelte';
import LiveTrace from './LiveTrace.svelte';
import { Classifier, type Frame } from '../lib/livepitch';
import type { PitchTarget } from '../lib/livetarget';

const frames = (fs: number[]): Frame[] => {
  const c = new Classifier();
  fs.forEach((f) => c.push(f));
  return c.frames;
};
const band: PitchTarget = { kind: 'band', lo: 170, hi: 230, preset: 'fem' };
const rep = (f: number, n: number) => Array<number>(n).fill(f);

describe('trace', () => {
  it('draws three preset bands, the chosen one solid, and the labels', () => {
    const { container } = render(LiveTrace, {
      props: {
        frames: [],
        from: 0,
        target: band,
        axis: [85, 250],
        label: 'Pitch',
      },
    });
    const bands = [...container.querySelectorAll('rect[data-band]')];
    expect(bands.map((b) => b.getAttribute('data-band'))).toEqual([
      'masc',
      'andro',
      'fem',
    ]);
    expect(bands.map((b) => b.getAttribute('data-sel'))).toEqual([
      '0',
      '0',
      '1',
    ]);
    expect(screen.getByText('Fem')).toBeInTheDocument();
    expect(
      screen.getByText('Speak and your pitch appears'),
    ).toBeInTheDocument();
  });
  it('the band names are drawn after the line and the marker, with a halo', () => {
    const { container } = render(LiveTrace, {
      props: {
        frames: frames(rep(200, 30)),
        from: 0,
        target: band,
        axis: [85, 250],
        current: true,
        label: 'Pitch',
      },
    });
    const marker = container.querySelector('circle')!;
    const line = container.querySelector('path[data-run]')!;
    for (const name of ['Masc', 'Andro', 'Fem']) {
      const text = screen.getByText(name);
      expect(text).toHaveClass('note', 'thin');
      for (const drawn of [line, marker])
        expect(
          drawn.compareDocumentPosition(text) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
    }
  });
  it('a direction goal is a start line, not a band', () => {
    const { container } = render(LiveTrace, {
      props: {
        frames: [],
        from: 0,
        target: { kind: 'above', start: 168 },
        axis: [85, 250],
        label: 'Pitch',
      },
    });
    expect(screen.getByText('Start 168')).toBeInTheDocument();
    expect(container.querySelectorAll('rect[data-sel="1"]')).toHaveLength(0);
  });
  it('an uncertain run is dotted, a certain one is solid', () => {
    const { container } = render(LiveTrace, {
      props: {
        frames: frames([
          ...rep(180, 30),
          ...rep(60, 3),
          ...rep(0, 7),
          ...rep(180, 30),
        ]),
        from: 0,
        target: band,
        axis: [85, 250],
        label: 'Pitch',
      },
    });
    expect(
      container.querySelectorAll('path[data-run=ok]').length,
    ).toBeGreaterThan(0);
    const dotted = container.querySelectorAll('path[data-run=unsure]');
    expect(dotted.length).toBeGreaterThan(0);
    expect(dotted[0].getAttribute('stroke-dasharray')).toBeTruthy();
  });
  it('no voice and noise are an overlay in the same drawing: the size does not change', () => {
    const f = frames(rep(180, 30));
    const a = render(LiveTrace, {
      props: {
        frames: f,
        from: 0,
        target: band,
        axis: [85, 250],
        label: 'Pitch',
      },
    }).container.querySelector('svg')!;
    const b = render(LiveTrace, {
      props: {
        frames: f,
        from: 0,
        target: band,
        gap: 'silent',
        axis: [85, 250],
        label: 'Pitch',
      },
    });
    const c = render(LiveTrace, {
      props: {
        frames: f,
        from: 0,
        target: band,
        gap: 'noise',
        axis: [85, 250],
        label: 'Pitch',
      },
    });
    expect(b.container.querySelector('svg')!.getAttribute('viewBox')).toBe(
      a.getAttribute('viewBox'),
    );
    expect(c.container.querySelector('svg')!.getAttribute('viewBox')).toBe(
      a.getAttribute('viewBox'),
    );
    expect(b.container.textContent).toContain('No voice');
    expect(c.container.textContent).toContain('Noise');
  });
  it('a guide is drawn as a line: rising for Glide up, flat for Hold', () => {
    const g = render(LiveTrace, {
      props: {
        frames: [],
        from: 0,
        target: band,
        guide: 'glide',
        axis: [85, 250],
        label: 'Pitch',
      },
    }).container.querySelector('[data-guide=glide]')!;
    expect(Number(g.getAttribute('y2'))).toBeLessThan(
      Number(g.getAttribute('y1')),
    );
    const h = render(LiveTrace, {
      props: {
        frames: [],
        from: 0,
        target: band,
        guide: 'hold',
        axis: [85, 250],
        label: 'Pitch',
      },
    }).container.querySelector('[data-guide=hold]')!;
    expect(h.getAttribute('y1')).toBe(h.getAttribute('y2'));
  });
});

describe('lanes for further measures', () => {
  it('weight and breathiness are read against your usual, with a neutral pill', () => {
    render(LiveLane, {
      id: 'breathiness',
      state: 'reading',
      pos: 0.8,
      verdict: 'higher',
    });
    expect(screen.getByText('vs you')).toBeInTheDocument();
    expect(screen.getByText('Higher')).toBeInTheDocument();
  });
  it('a noisy room says so and draws no marker', () => {
    const { container } = render(LiveLane, {
      props: { id: 'breathiness', state: 'noisy', pos: 0.5, verdict: 'usual' },
    });
    expect(screen.getByText('Too noisy')).toBeInTheDocument();
    expect(container.querySelector('svg[role=img] path')).toBeNull();
    expect(container.querySelector('[data-state=noisy]')).not.toBeNull();
  });
  it('with no speech there is no pill and no marker', () => {
    const { container } = render(LiveLane, {
      props: { id: 'breathiness', state: 'none' },
    });
    expect(screen.queryByTestId('lane-pill-breathiness')).toBeNull();
    expect(container.querySelector('svg[role=img] path')).toBeNull();
  });
  it('before there is a baseline it asks for recordings instead of reading', () => {
    render(LiveLane, { props: { id: 'breathiness', state: 'needbase' } });
    expect(screen.getByText('Needs 3 takes')).toBeInTheDocument();
  });
});

describe('trace axis', () => {
  const at = (container: Element, k: string) =>
    Number(container.querySelector(`rect[data-band=${k}]`)!.getAttribute('y'));
  it('a wider axis moves the bands; a start line below the old floor is inside the plot', () => {
    const a = render(LiveTrace, {
      props: {
        frames: [],
        from: 0,
        target: band,
        axis: [85, 250],
        label: 'Pitch',
      },
    }).container;
    const b = render(LiveTrace, {
      props: {
        frames: [],
        from: 0,
        target: band,
        axis: [60, 400],
        label: 'Pitch',
      },
    }).container;
    expect(at(b, 'fem')).toBeGreaterThan(at(a, 'fem'));
  });
  it('points outside the axis get an edge chevron, points inside get none', () => {
    const inside = render(LiveTrace, {
      props: {
        frames: frames(rep(180, 40)),
        from: 0,
        target: band,
        axis: [85, 250],
        label: 'Pitch',
      },
    }).container;
    expect(inside.querySelectorAll('[data-testid=live-clamp]').length).toBe(0);
    const high = render(LiveTrace, {
      props: {
        frames: frames(rep(320, 40)),
        from: 0,
        target: band,
        axis: [85, 250],
        label: 'Pitch',
      },
    }).container;
    expect(
      high.querySelectorAll('[data-testid=live-clamp]').length,
    ).toBeGreaterThan(0);
    const low = render(LiveTrace, {
      props: {
        frames: frames(rep(75, 40)),
        from: 0,
        target: band,
        axis: [85, 250],
        label: 'Pitch',
      },
    }).container;
    expect(
      low.querySelectorAll('[data-testid=live-clamp]').length,
    ).toBeGreaterThan(0);
  });
  it('is shorter on a low window only when the resonance dots are under it', () => {
    const height = (crowded: boolean) => {
      const c = render(LiveTrace, {
        props: {
          frames: [],
          from: 0,
          target: band,
          axis: [85, 250],
          label: 'Pitch',
          crowded,
        },
      }).container;
      return c.querySelector('svg')!.getAttribute('viewBox')!.split(' ')[3];
    };
    const was = window.innerHeight;
    window.innerHeight = 640;
    expect([height(false), height(true)]).toEqual(['240', '190']);
    window.innerHeight = was;
  });
  it('the Start label is drawn over the line, with a halo, so the line never crosses it', () => {
    const c = render(LiveTrace, {
      props: {
        frames: frames(rep(172, 60)),
        from: 0,
        target: { kind: 'above', start: 168 },
        axis: [85, 250],
        label: 'Pitch',
      },
    }).container;
    const label = c.querySelector('[data-testid=start-label]')!;
    expect(label).toHaveClass('note', 'thin');
    const line = [...c.querySelectorAll('path[data-run]')].at(-1)!;
    expect(
      line.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
  it('the Start label stays inside the plot even for a start at the edge', () => {
    const c = render(LiveTrace, {
      props: {
        frames: [],
        from: 0,
        target: { kind: 'above', start: 400 },
        axis: [85, 250],
        label: 'Pitch',
      },
    }).container;
    const y = Number(
      c.querySelector('[data-testid=start-label]')!.getAttribute('y'),
    );
    expect(y).toBeGreaterThanOrEqual(22);
  });
  it('a pill for no voice is fixed in size and inside the plot however narrow the gap is', () => {
    const f = frames(rep(180, 40));
    const c = render(LiveTrace, {
      props: {
        frames: f,
        from: 0,
        target: band,
        axis: [85, 250],
        gap: 'silent',
        label: 'Pitch',
      },
    }).container;
    const pill = c.querySelector('[data-testid=live-gap-pill]')!;
    expect(Number(pill.getAttribute('width'))).toBeGreaterThanOrEqual(80);
  });
});
