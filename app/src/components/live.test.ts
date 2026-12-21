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
    const { container } = render(LiveTrace, { props: { frames: [], from: 0, target: band, label: 'Pitch' } });
    const bands = [...container.querySelectorAll('rect[data-band]')];
    expect(bands.map((b) => b.getAttribute('data-band'))).toEqual(['masc', 'andro', 'fem']);
    expect(bands.map((b) => b.getAttribute('data-sel'))).toEqual(['0', '0', '1']);
    expect(screen.getByText('Fem')).toBeInTheDocument();
    expect(screen.getByText('Speak and your pitch appears')).toBeInTheDocument();
  });
  it('a direction goal is a start line, not a band', () => {
    const { container } = render(LiveTrace, { props: { frames: [], from: 0, target: { kind: 'above', start: 168 }, label: 'Pitch' } });
    expect(screen.getByText('Start 168')).toBeInTheDocument();
    expect(container.querySelectorAll('rect[data-sel="1"]')).toHaveLength(0);
  });
  it('an uncertain run is dotted, a certain one is solid', () => {
    const { container } = render(LiveTrace, { props: { frames: frames([...rep(180, 30), ...rep(70, 3), ...rep(0, 7), ...rep(180, 30)]), from: 0, target: band, label: 'Pitch' } });
    expect(container.querySelectorAll('path[data-run=ok]').length).toBeGreaterThan(0);
    const dotted = container.querySelectorAll('path[data-run=unsure]');
    expect(dotted.length).toBeGreaterThan(0);
    expect(dotted[0].getAttribute('stroke-dasharray')).toBeTruthy();
  });
  it('no voice and noise are an overlay in the same drawing: the size does not change', () => {
    const f = frames(rep(180, 30));
    const a = render(LiveTrace, { props: { frames: f, from: 0, target: band, label: 'Pitch' } }).container.querySelector('svg')!;
    const b = render(LiveTrace, { props: { frames: f, from: 0, target: band, gap: 'silent', label: 'Pitch' } });
    const c = render(LiveTrace, { props: { frames: f, from: 0, target: band, gap: 'noise', label: 'Pitch' } });
    expect(b.container.querySelector('svg')!.getAttribute('viewBox')).toBe(a.getAttribute('viewBox'));
    expect(c.container.querySelector('svg')!.getAttribute('viewBox')).toBe(a.getAttribute('viewBox'));
    expect(b.container.textContent).toContain('No voice');
    expect(c.container.textContent).toContain('Noise');
  });
  it('a guide is drawn as a line: rising for Glide up, flat for Hold', () => {
    const g = render(LiveTrace, { props: { frames: [], from: 0, target: band, guide: 'glide', label: 'Pitch' } }).container.querySelector('[data-guide=glide]')!;
    expect(Number(g.getAttribute('y2'))).toBeLessThan(Number(g.getAttribute('y1')));
    const h = render(LiveTrace, { props: { frames: [], from: 0, target: band, guide: 'hold', label: 'Pitch' } }).container.querySelector('[data-guide=hold]')!;
    expect(h.getAttribute('y1')).toBe(h.getAttribute('y2'));
  });
});

describe('lanes for further measures', () => {
  it('weight and breathiness are read against your usual, with a neutral pill', () => {
    render(LiveLane, { id: 'weight', value: 0.8 });
    expect(screen.getByText('vs you')).toBeInTheDocument();
    expect(screen.getByText('Higher')).toBeInTheDocument();
  });
  it('resonance has no status pill', () => {
    render(LiveLane, { id: 'resonance', value: 100 });
    expect(screen.queryByText(/Higher|Lower|Usual|In range/)).toBeNull();
  });
});
