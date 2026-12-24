import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import MapInspector from './MapInspector.svelte';
import NearVoices from './NearVoices.svelte';

const ref = {
  n: 6,
  f0: [200, 204, 203, 150, 205, 210],
  scale: [1.1, 1.12, 1.09, 0.9, 1.11, 1.13],
  lo: [],
  hi: [],
  label: ['F', 'F', 'F', 'M', 'F', 'F'],
  corpus: [
    'LibriSpeech',
    'LibriSpeech',
    'VCTK',
    'VCTK',
    'LibriSpeech',
    'LibriSpeech',
  ],
  clip: ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'],
  dur: [4.2, 5, 0, 3, 6, 7],
  values: {
    f0_med: [200, 204, 203, 150, 205, 210],
    f0_p90: [260, 262, 261, 190, 263, 264],
    f0_sd: [3.1, 3.2, 3.3, 3.4, 3.5, 3.6],
    ln_s: [1.1, 1.12, 1.09, 0.9, 1.11, 1.13],
    f2n: [0.09, 0.08, 0.07, -0.09, 0.06, 0.05],
    ln_speak: [null, 6200, 6100, 4500, 6000, 5900],
    vdisp: [0.4, 0.41, 0.39, 0.3, 0.42, 0.43],
  },
};
const measured = {
  values: {
    f0_med: 190,
    f0_p90: 240,
    f0_sd: 3.1,
    ln_s: 1.0,
    f2n: -0.03,
    ln_speak: 5400,
    vdisp: 0.4,
  },
  rejected: [],
};
const row = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name}\\s*:`) });
const spoken = (el: HTMLElement) =>
  [...el.querySelectorAll('.text > *, .value > .sr-only')]
    .map((n) => n.textContent)
    .join('');
const user = {
  id: 's9',
  date: '2026-11-22T10:00:00Z',
  f0: 190,
  f0Ci: [184, 196] as [number, number],
  scale: 1.0,
  ci: [0.97, 1.03] as [number, number],
};

describe('MapInspector', () => {
  const open = (extra: Record<string, unknown> = {}) =>
    render(MapInspector, {
      reference: ref,
      user,
      measured,
      selected: { kind: 'ref', index: 0 },
      sheet: false,
      onclose: () => {},
      onpick: () => {},
      ...extra,
    });

  it('a reference voice: source, seven measurements with your difference, and its neighbours', () => {
    open();
    const p = screen.getByRole('complementary', { name: 'Selected voice' });
    expect(p).toHaveTextContent('Female voice');
    expect(p).toHaveTextContent('LibriSpeech dataset');
    expect(screen.getAllByTestId('measure')).toHaveLength(7);
    expect(row('Pitch')).toHaveTextContent('200 Hz');
    expect(row('Pitch')).toHaveTextContent('+10 Hz');
    expect(row('Pitch')).toHaveTextContent(', 10 hertz higher than you');
    expect(row('Resonance')).toHaveTextContent(', 10 points brighter than you');
    expect(row('Vowel brightness')).toHaveTextContent('Brighter than most');
    expect(row('Vowel brightness')).toHaveTextContent(', brighter than you');
    expect(row('“s” brightness')).toHaveTextContent('Not measured');
    expect(p).not.toHaveTextContent('Compared with you');
    expect(
      screen.queryByRole('button', { name: 'Play mine, then this voice' }),
    ).toBeNull();
    const near = within(
      within(p).getByRole('region', { name: 'Near this voice' }),
    );
    expect(near.getAllByRole('button', { name: /^Play voice/ })).toHaveLength(
      3,
    );
  });

  it('opens one row at a time, with the numbers of both voices', async () => {
    open();
    await fireEvent.click(row('Pitch'));
    expect(row('Pitch')).toHaveAttribute('aria-expanded', 'true');
    const table = within(screen.getByRole('table'));
    expect(table.getByRole('row', { name: /^This voice/ })).toHaveTextContent(
      /200 Hz\s*\d+ to \d+/,
    );
    expect(table.getByRole('row', { name: /^You/ })).toHaveTextContent(
      '190 Hz',
    );
    expect(
      screen.getByRole('img', { name: /^Typical female voice \d+ Hz/ }),
    ).toBeInTheDocument();
    await fireEvent.click(row('Resonance'));
    expect(row('Pitch')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByRole('table')).toHaveLength(1);
  });

  it('without a recording: one voice, one lane, and where yours would come from', () => {
    open({ user: undefined, measured: undefined });
    const p = screen.getByRole('complementary', { name: 'Selected voice' });
    expect(p).toHaveTextContent('Make a recording to see yours here.');
    expect(p).not.toHaveTextContent('than you');
    expect(screen.queryAllByTestId('diff')).toHaveLength(0);
    for (const r of screen.getAllByTestId('voice-range'))
      expect(r).toHaveAttribute('data-who', 'voice');
  });

  it('a rejected resonance puts nothing of yours in its row: "Not compared"', async () => {
    open({
      user: { ...user, scale: NaN, ci: [NaN, NaN] },
      measured: {
        values: { ...measured.values, ln_s: null },
        rejected: ['ln_s'],
      },
    });
    const r = row('Resonance');
    expect(spoken(r)).not.toContain('than you');
    expect(r.querySelectorAll('[data-who="you"]')).toHaveLength(0);
    expect(r.querySelectorAll('[data-who="voice"]')).toHaveLength(1);
    await fireEvent.click(r);
    expect(screen.getByRole('row', { name: /^You/ })).toHaveTextContent(
      'Not compared',
    );
  });

  it('on a phone pitch and resonance are in view, the rest behind "More measurements"', async () => {
    open({ sheet: true });
    expect(screen.getAllByTestId('measure')).toHaveLength(2);
    await fireEvent.click(
      screen.getByRole('button', { name: 'More measurements' }),
    );
    expect(screen.getAllByTestId('measure')).toHaveLength(7);
    expect(
      screen.getByRole('button', { name: 'Fewer measurements' }),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it.each([
    ['side panel, labels on', false, true, 'Female voice'],
    ['side panel, labels off', false, false, 'Comparison voice'],
    ['sheet, labels on', true, true, 'Female voice'],
    ['sheet, labels off', true, false, 'Comparison voice'],
  ])('titles the voice once (%s)', (_, sheet, labels, title) => {
    const { container } = render(MapInspector, {
      reference: ref,
      user,
      selected: { kind: 'ref', index: 0 },
      sheet,
      labels,
      onclose: () => {},
      onpick: () => {},
    });
    // the title is the heading (or the sheet's name line), which is also what a screen reader reads
    expect(container.querySelector('.top h2')?.textContent).toBe(title);
    expect(container.textContent).not.toMatch(/voice\s+voice/i);
  });

  it('compares the voice with the target bands', () => {
    render(MapInspector, {
      reference: ref,
      user,
      selected: { kind: 'ref', index: 0 },
      sheet: false,
      goal: { f0: [150, 180], sc: [0.954, 1.276] },
      onclose: () => {},
      onpick: () => {},
    });
    const t = screen.getByTestId('vs-target');
    expect(t).toHaveTextContent('Pitch above 150–180 Hz');
    expect(t).toHaveTextContent('Resonance inside 95–128 %');
  });

  it('you: your session with both ranges and a link to its page', () => {
    render(MapInspector, {
      reference: ref,
      user,
      selected: { kind: 'you', index: 0 },
      sheet: false,
      onclose: () => {},
      onpick: () => {},
    });
    const p = screen.getByRole('complementary', { name: 'Selected voice' });
    expect(p).toHaveTextContent('Your session');
    expect(p).toHaveTextContent('95% range 184 to 196');
    expect(
      within(p).getByRole('link', { name: 'Open session' }),
    ).toHaveAttribute('href', '#/session/s9');
  });

  it('as a sheet it is hidden until something is selected', async () => {
    const props = {
      reference: ref,
      user,
      selected: null as { kind: 'ref' | 'you'; index: number } | null,
      sheet: true,
      onclose: () => {},
      onpick: () => {},
    };
    const { rerender, container } = render(MapInspector, props);
    expect(container.querySelector('aside')).toHaveAttribute('hidden');
    await rerender({ ...props, selected: { kind: 'ref', index: 3 } });
    const p = screen.getByRole('complementary', { name: 'Selected voice' });
    expect(p).toHaveTextContent('Male voice');
  });

  it('the neighbour rows pick a voice on the map', async () => {
    const onpick = vi.fn();
    render(MapInspector, {
      reference: ref,
      user,
      selected: { kind: 'ref', index: 0 },
      sheet: false,
      onclose: () => {},
      onpick,
    });
    const rows = screen.getAllByRole('button', { name: /on the map$/ });
    await fireEvent.click(rows[0]);
    expect(onpick).toHaveBeenCalledTimes(1);
  });
});

describe('NearVoices locate', () => {
  it('each row links to the map with that voice and the session', () => {
    render(NearVoices, {
      reference: ref,
      f0: 200,
      scale: 1.1,
      title: 'Voices near this session',
      sessionId: 's9',
    });
    const links = screen.getAllByRole('link', { name: /on the map$/ });
    expect(links).toHaveLength(5);
    expect(links[0]).toHaveAttribute('href', '#/map?voice=c0&session=s9');
  });
});
