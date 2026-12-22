import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import VoiceMap from './VoiceMap.svelte';
import MapInspector from './MapInspector.svelte';
import { setPerception } from '../lib/perceptionStore.svelte';

const ref = {
  n: 3,
  f0: [200, 204, 110],
  scale: [1.1, 1.12, 0.9],
  lo: [],
  hi: [],
  label: ['F', 'F', 'M'],
  corpus: ['LibriSpeech', 'LibriSpeech', 'VCTK'],
  clip: ['c0', 'c1', 'c2'],
  // voice 0: leans feminine, a take from either way to feminine; voice 1: less certain; voice 2: masculine
  heard: { band: [3, 4, 0], less: [0, 1, 0], lo: [2, 4, 0], hi: [4, 4, 0] },
};
const user = { f0: 200, f0Ci: [190, 210] as [number, number], scale: 1.1, ci: [1.05, 1.15] as [number, number] };
const inspector = (index: number, extra: Record<string, unknown> = {}) =>
  render(MapInspector, {
    reference: ref,
    heard: ref.heard,
    user,
    selected: { kind: 'ref', index },
    sheet: false,
    onclose: () => {},
    onpick: () => {},
    ...extra,
  });
const chip = () => screen.queryByRole('button', { name: /Heard in between/ });
afterEach(() => setPerception('ask'));

describe('heard-as in the inspector', () => {
  it('shows the headline, the one-take range and ◆ for you, said once to a screen reader', () => {
    inspector(0, { youBand: 2 });
    const s = screen.getByRole('region', { name: 'Heard as' });
    expect(s).toHaveTextContent('May lean feminine');
    expect(s).toHaveTextContent('Experimental');
    const img = within(s).getByRole('img');
    expect(img).toHaveAccessibleName('One take: either way to feminine. You: either way.');
    const steps = [...img.querySelectorAll('[data-step]')];
    expect(steps.map((e) => e.className.includes('rg'))).toEqual([false, false, true, false, true]);
    expect(steps.map((e) => e.classList.contains('cur'))).toEqual([false, false, false, true, false]);
    expect(steps.map((e) => !!e.querySelector('[data-testid="heard-you"]'))).toEqual([false, false, true, false, false]);
    expect(within(s).getByTestId('heard-key').textContent?.replace(/\s+/g, ' ').trim()).toBe('All its speech One take You');
  });
  it('has no ◆ and no "You" without your result, and no range key when a take is the same', () => {
    inspector(2);
    expect(screen.queryByTestId('heard-you')).toBeNull();
    expect(screen.getByRole('img', { name: 'One take: same.' })).toBeInTheDocument();
    expect(screen.getByTestId('heard-key')).not.toHaveTextContent(/You|One take/);
  });
  it('says less certain with empty steps and no estimate', () => {
    inspector(1, { youBand: 2 });
    const s = screen.getByRole('region', { name: 'Heard as' });
    expect(s).toHaveTextContent('Less certain');
    expect(s).toHaveTextContent('Unusual for the reference voices.');
    expect(within(s).getByRole('img', { name: 'No estimate for this voice' })).toBeInTheDocument();
    expect(screen.queryByTestId('heard-you')).toBeNull();
    expect(screen.queryByTestId('heard-key')).toBeNull();
  });
  it('is one row in the phone sheet, in words for a screen reader', () => {
    inspector(0, { sheet: true, youBand: 3 });
    const row = screen.getByTestId('heard');
    expect(row.querySelector('.sr-only')).toHaveTextContent(
      'Heard as: Leans feminine, one take: either way to feminine. You: leans feminine.',
    );
    expect(within(row).getByTestId('heard-mini')).toHaveAttribute('aria-hidden', 'true');
    expect(row).toHaveTextContent('· you: leans feminine');
  });
});

describe('heard-as on the map', () => {
  it('has a list column with the band and, in words, the span', async () => {
    render(VoiceMap, { reference: ref, user });
    await fireEvent.click(screen.getByRole('button', { name: 'List' }));
    const t = screen.getByRole('table');
    expect(within(t).getByRole('columnheader', { name: 'Heard as' })).toBeInTheDocument();
    expect(t).toHaveTextContent('Heard as: Leans feminine, one take: either way to feminine');
    expect(t).toHaveTextContent('Heard as: Less certain');
  });
  it('offers "Heard in between" on the label-free plot, ringing those voices', async () => {
    render(VoiceMap, { reference: ref, user });
    expect(chip()).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Gender labels' }));
    expect(chip()).toHaveAttribute('aria-pressed', 'false');
    expect(chip()).toHaveTextContent('1');
    expect(screen.queryByTestId('map-between')).toBeNull();
    await fireEvent.click(chip()!);
    expect(screen.getByTestId('map-between').querySelectorAll('circle')).toHaveLength(1);
    const legend = screen.getByRole('list', { name: 'Legend' });
    expect(legend).toHaveTextContent('Heard in between');
    expect(legend).toHaveTextContent('Other voices');
    expect(screen.getByRole('application')).toHaveAccessibleName(/^Voices heard in between are highlighted\./);
    await fireEvent.click(screen.getByRole('button', { name: 'Gender labels' }));
    expect(chip()).toBeNull();
    expect(screen.queryByTestId('map-between')).toBeNull();
  });
  it('is gone everywhere, screen-reader text included, once the estimate is hidden', async () => {
    const { container } = render(VoiceMap, { reference: ref, user, youBand: 3 });
    await fireEvent.click(screen.getByRole('button', { name: 'Gender labels' }));
    await fireEvent.click(chip()!);
    await fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowRight', shiftKey: true });
    expect(screen.getByTestId('heard')).toBeInTheDocument();
    setPerception('off');
    await Promise.resolve();
    const gone = () => {
      expect(screen.queryByTestId('heard')).toBeNull();
      expect(screen.queryByTestId('map-between')).toBeNull();
      expect(chip()).toBeNull();
      expect(container.innerHTML).not.toMatch(/heard|one take/i);
    };
    gone();
    await fireEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    gone();
  });
  it('calls the corpus labels "Label", never "Self-reported"', async () => {
    const { container } = render(VoiceMap, { reference: ref, user });
    await fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowRight', shiftKey: true });
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent('Female (label)');
    expect(screen.getByRole('complementary', { name: 'Selected voice' })).toHaveTextContent('· label');
    expect(screen.getByTestId('labels-note')).toHaveTextContent('Labels from the datasets. Not used for your goal.');
    expect(container.innerHTML).not.toMatch(/self.?reported/i);
    await fireEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByRole('columnheader', { name: 'Label' })).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/self.?reported/i);
  });
});
