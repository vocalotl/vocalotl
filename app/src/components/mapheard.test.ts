import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  // voice 0: its bar crosses the middle; voice 1: less certain; voice 2: wholly past the masculine end
  heard: {
    less: [0, 1, 0],
    at: [0.4, null, -2],
    lo: [-0.1, null, -2.6],
    hi: [0.9, null, -1.7],
  },
};
const user = {
  f0: 200,
  f0Ci: [190, 210] as [number, number],
  scale: 1.1,
  ci: [1.05, 1.15] as [number, number],
};
const you = { at: 0.5, lo: 0.1, hi: 1.7 };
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
const chip = () => screen.queryByRole('button', { name: /Heard as ambiguous/ });
const bars = (in_: Element) =>
  [...in_.querySelectorAll<HTMLElement>('[data-testid="heard-bar"]')].map(
    (b) => [
      Math.round(parseFloat(b.style.left)),
      Math.round(parseFloat(b.style.width)),
      [...b.classList].filter((c) => c.startsWith('past')).join(' '),
    ],
  );
const voiceLanes = (range: Element) =>
  [...range.children].map((l) => l.classList.contains('voice'));
const key = () =>
  screen.getByTestId('heard-key').textContent?.replace(/\s+/g, ' ').trim();
const showList = () =>
  fireEvent.click(screen.getByRole('button', { name: 'List' }));
beforeEach(() => setPerception('on'));
afterEach(() => setPerception('ask'));

describe('heard-as in the inspector', () => {
  it('shows the headline and both bars on one scale, said once to a screen reader', () => {
    inspector(0, { you });
    const s = screen.getByRole('region', { name: 'Heard as' });
    expect(s).toHaveTextContent('Ambiguous to feminine');
    expect(s).toHaveTextContent('Experimental');
    const img = within(s).getByRole('img');
    expect(img).toHaveAccessibleName(
      'One take: from ambiguous to the feminine side, 33 % of the scale. You: from ambiguous to the feminine end, 47 % of the scale.',
    );
    // the voice first, you below, with the diamond on your lane only
    expect(bars(img)).toEqual([
      [47, 33, ''],
      [53, 47, 'past-hi'],
    ]);
    expect(within(img).getAllByTestId('heard-take')).toHaveLength(1);
    expect(img.children[0]).not.toContainElement(
      within(img).getByTestId('heard-take'),
    );
    expect(key()).toBe('One take You');
    // the diamond is where your take is: 0.5 on a scale from -1.5 to 1.5
    expect(
      parseFloat(within(img).getByTestId('heard-take').style.left),
    ).toBeCloseTo(66.67, 1);
    // the voice's lane is in the voice colour, yours is not
    expect(voiceLanes(img)).toEqual([true, false]);
    expect(within(s).getByTestId('heard-ends')).toHaveTextContent(
      /Masculine\s+Ambiguous\s+Feminine/,
    );
  });
  it('draws a stub with an arrow for a voice wholly past an end, without you when you have no result', () => {
    inspector(2);
    const img = screen.getByRole('img');
    expect(img).toHaveAccessibleName('One take: past the masculine end.');
    expect(bars(img)).toEqual([[0, 4, 'past-lo']]);
    expect(screen.queryByTestId('heard-take')).toBeNull();
    expect(key()).toBe('One take');
  });
  it('says less certain with no scale', () => {
    inspector(1, { you });
    const s = screen.getByRole('region', { name: 'Heard as' });
    expect(s).toHaveTextContent('Less certain');
    expect(s).toHaveTextContent('Unusual for the reference voices.');
    expect(screen.queryByTestId('heard-range')).toBeNull();
    expect(screen.queryByTestId('heard-key')).toBeNull();
  });
  it('has the headline, both bars and the key in the phone sheet', () => {
    inspector(0, { sheet: true, you });
    const row = screen.getByTestId('heard');
    expect(row).toHaveTextContent(/Heard as:\s*Ambiguous to feminine/);
    expect(within(row).getByRole('img')).toHaveAccessibleName(
      /^One take: .+\. You: .+\.$/,
    );
    expect(bars(row)).toHaveLength(2);
    expect(voiceLanes(within(row).getByRole('img'))).toEqual([true, false]);
    expect(key()).toBe('One take You');
  });
});

describe('heard-as on the map', () => {
  it('lists you first, on the same scale as the voices, with words only for a screen reader', async () => {
    render(VoiceMap, { reference: ref, user, you });
    await showList();
    const t = screen.getByRole('table');
    expect(
      within(t).getByRole('columnheader', { name: 'Heard as' }),
    ).toBeInTheDocument();
    const rows = within(t).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveAttribute('data-testid', 'list-you');
    expect(rows[0]).toHaveTextContent('You');
    expect(rows[0]).toHaveTextContent(
      'Heard as: Ambiguous to feminine. This take: the feminine side. Possible range: from ambiguous to the feminine end, 47 % of the scale.',
    );
    expect(within(rows[0]).getByTestId('heard-ends')).toHaveTextContent(
      /^\s*Masculine\s+Feminine\s*$/,
    );
    expect(within(rows[0]).queryByTestId('heard-take')).toBeNull();
    expect(t).toHaveTextContent(
      'Heard as: Ambiguous to feminine. One take: from ambiguous to the feminine side, 33 % of the scale',
    );
    expect(t).toHaveTextContent('Heard as: Less certain');
    expect(t).toHaveTextContent('Heard as: May sound masculine');
    // no words beside the bars
    for (const r of rows.slice(1))
      expect(within(r).queryByTestId('heard-ends')).toBeNull();
    expect(key()).toBe('One take');
    // your bar is in your colour, every other in the voice colour
    const lanes = rows.map((r) => {
      const range = within(r).queryByTestId('heard-range');
      return range && voiceLanes(range).join();
    });
    expect(lanes[0]).toBe('false');
    expect(new Set(lanes.slice(1).filter(Boolean))).toEqual(new Set(['true']));
  });
  it('has the same You row in the narrow list', async () => {
    // a table wider than the card falls back to rows; jsdom has no layout, so give the table a width
    const width = vi
      .spyOn(HTMLTableElement.prototype, 'scrollWidth', 'get')
      .mockReturnValue(2000);
    render(VoiceMap, { reference: ref, user, you });
    await showList();
    expect(screen.queryByRole('table')).toBeNull();
    const list = screen.getByTestId('map-list');
    const mine = within(list).getByTestId('list-you');
    expect(mine).toHaveTextContent('Heard as: Ambiguous to feminine.');
    expect(within(mine).getByTestId('heard-ends')).toBeInTheDocument();
    expect(list).toHaveTextContent('Heard as: Less certain');
    width.mockRestore();
  });
  it('says Less certain in your row when your take is', async () => {
    render(VoiceMap, { reference: ref, user, you: null });
    await showList();
    const mine = screen.getByTestId('list-you');
    expect(mine).toHaveTextContent('Heard as: Less certain');
    expect(within(mine).queryByTestId('heard-range')).toBeNull();
  });
  // "Map only", chosen or not, is "not your results"
  for (const setting of ['map', 'ask'] as const)
    it(`shows the voices but nothing of your own result while the setting is "${setting}"`, async () => {
      setPerception(setting);
      render(VoiceMap, { reference: ref, user, you });
      await fireEvent.keyDown(screen.getByRole('application'), {
        key: 'ArrowRight',
        shiftKey: true,
      });
      const panel = screen.getByTestId('heard');
      expect(panel).not.toHaveTextContent(/you:|your/i);
      expect(within(panel).queryByTestId('heard-take')).toBeNull();
      expect(panel.innerHTML).not.toMatch(/You:/);
      await showList();
      const mine = screen.getByTestId('list-you');
      expect(mine).toHaveTextContent('200 Hz');
      expect(mine.innerHTML).not.toMatch(/heard|take|range|feminine/i);
      // the ends are still named, under the key
      expect(screen.getByTestId('map-list')).toHaveTextContent(
        'Masculine ↔ Feminine',
      );
      setPerception('on'); // the same map, once chosen
      await waitFor(() =>
        expect(screen.getByTestId('list-you')).toHaveTextContent('Heard as:'),
      );
    });
  it('announces a ringed voice as heard as ambiguous, only while the chip is on', async () => {
    render(VoiceMap, { reference: ref, user });
    const plot = screen.getByRole('application');
    const said = () => screen.getByRole('status').textContent ?? '';
    // the first press takes the middle voice by pitch; then two presses left and two right reach the others
    const everyVoice = async () => {
      const all: string[] = [];
      for (const k of [
        'ArrowRight',
        'ArrowLeft',
        'ArrowLeft',
        'ArrowRight',
        'ArrowRight',
      ]) {
        await fireEvent.keyDown(plot, { key: k, shiftKey: true });
        all.push(said());
      }
      return all;
    };
    await fireEvent.click(
      screen.getByRole('button', { name: 'Gender labels' }),
    );
    expect((await everyVoice()).join(' ')).not.toMatch(/heard as ambiguous/i);
    await fireEvent.click(chip()!);
    const heard = await everyVoice();
    // voice 0 (200 Hz) alone crosses the middle; 1 is less certain, 2 is masculine
    expect(heard.some((s) => s.startsWith('200 Hz'))).toBe(true);
    for (const s of heard.filter((s) => s.startsWith('200 Hz')))
      expect(s).toMatch(/\. Heard as ambiguous$/);
    for (const s of heard.filter((s) => !s.startsWith('200 Hz')))
      expect(s).not.toMatch(/heard as ambiguous/i);
    await fireEvent.click(chip()!);
    expect((await everyVoice()).join(' ')).not.toMatch(/heard as ambiguous/i);
  });
  it('offers "Heard as ambiguous" on the label-free plot, ringing the bars that cross the middle', async () => {
    render(VoiceMap, { reference: ref, user });
    expect(chip()).toBeNull();
    await fireEvent.click(
      screen.getByRole('button', { name: 'Gender labels' }),
    );
    expect(chip()).toHaveAttribute('aria-pressed', 'false');
    expect(chip()).toHaveTextContent('1');
    expect(screen.queryByTestId('map-between')).toBeNull();
    await fireEvent.click(chip()!);
    expect(
      screen.getByTestId('map-between').querySelectorAll('circle'),
    ).toHaveLength(1);
    const legend = screen.getByRole('list', { name: 'Legend' });
    expect(legend).toHaveTextContent('Heard as ambiguous');
    expect(screen.getByRole('application')).toHaveAccessibleName(
      /^Voices heard as ambiguous are highlighted\./,
    );
    await fireEvent.click(
      screen.getByRole('button', { name: 'Gender labels' }),
    );
    expect(chip()).toBeNull();
    expect(screen.queryByTestId('map-between')).toBeNull();
  });
  it('leaves nothing anywhere, screen reader text and the You row included, once hidden', async () => {
    const { container } = render(VoiceMap, { reference: ref, user, you });
    await fireEvent.click(
      screen.getByRole('button', { name: 'Gender labels' }),
    );
    await fireEvent.click(chip()!);
    await fireEvent.keyDown(screen.getByRole('application'), {
      key: 'ArrowRight',
      shiftKey: true,
    });
    expect(screen.getByTestId('heard')).toBeInTheDocument();
    setPerception('off');
    await Promise.resolve();
    const gone = () => {
      expect(screen.queryByTestId('heard')).toBeNull();
      expect(screen.queryByTestId('map-between')).toBeNull();
      expect(chip()).toBeNull();
      expect(document.body.innerHTML).not.toMatch(
        /heard|one take|feminine|masculine/i,
      );
    };
    gone();
    await showList();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByTestId('list-you')).toHaveTextContent('200 Hz');
    expect(container).toBeInTheDocument();
    gone();
  });
  it('calls the corpus labels "Label", never "Self-reported"', async () => {
    const { container } = render(VoiceMap, { reference: ref, user });
    await fireEvent.keyDown(screen.getByRole('application'), {
      key: 'ArrowRight',
      shiftKey: true,
    });
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent(
      'Female (label)',
    );
    expect(
      screen.getByRole('complementary', { name: 'Selected voice' }),
    ).toHaveTextContent('· label');
    expect(screen.getByTestId('labels-note')).toHaveTextContent(
      'Labels from the datasets. Not used for your goal.',
    );
    expect(container.innerHTML).not.toMatch(/self.?reported/i);
    await showList();
    expect(
      screen.getByRole('columnheader', { name: 'Label' }),
    ).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/self.?reported/i);
  });
});
