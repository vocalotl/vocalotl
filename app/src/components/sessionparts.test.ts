import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AudioLines from '@lucide/svelte/icons/audio-lines';
import { checkSummary, placeOf } from '../lib/sessionview';
import {
  deleteSession,
  listSessions,
  resetDb,
  saveSession,
} from '../lib/storage';
import { mkSession } from '../lib/testkit';
import ComparePanel from './ComparePanel.svelte';
import HowMeasured from './HowMeasured.svelte';
import MetricCard from './MetricCard.svelte';
import RecordingChecks from './RecordingChecks.svelte';
import SessionDelete from './SessionDelete.svelte';
import SessionHeader from './SessionHeader.svelte';
import SessionMapCard from './SessionMapCard.svelte';
import SessionMenu from './SessionMenu.svelte';
import SessionNav from './SessionNav.svelte';

const a = mkSession('a', '2026-12-01T10:00:00Z', { f0MedianHz: 180 });
const b = mkSession('b', '2026-12-05T10:00:00Z', {
  f0MedianHz: 200,
  bytes: 64000,
});
const noop = () => {};
// 40 voices, so that both groups have a middle 80%
const reference = {
  n: 40,
  f0: Array.from({ length: 40 }, (_, i) => (i < 20 ? 180 + i * 3 : 90 + i)),
  scale: Array.from({ length: 40 }, (_, i) => (i < 20 ? 1.05 : 0.9)),
  lo: [],
  hi: [],
  label: Array.from({ length: 40 }, (_, i) => (i < 20 ? 'F' : 'M')),
  corpus: Array.from({ length: 40 }, () => 'VCTK'),
};
afterEach(() => vi.restoreAllMocks());

describe('SessionNav', () => {
  it('links to the neighbours by name; an end of the list is disabled', () => {
    render(SessionNav, { older: a, newer: null });
    expect(
      screen.getByRole('link', { name: /^Previous session, / }),
    ).toHaveAttribute('href', '#/session/a');
    expect(
      screen.getByRole('button', { name: 'Next session (none)' }),
    ).toBeDisabled();
  });
});

describe('SessionMenu and SessionDelete', () => {
  beforeEach(async () => {
    resetDb();
    for (const s of await listSessions()) await deleteSession(s.id);
  });
  it('offers the recording only when there is one', async () => {
    const ondelete = vi.fn();
    const { unmount } = render(SessionMenu, { session: a, ondelete });
    const open = async () => {
      const t = screen.getByRole('button', { name: 'Session actions' });
      await fireEvent.keyDown(t, { key: 'Enter' });
      return screen.findByTestId('delete-this-session');
    };
    await open();
    for (const id of ['download-recording', 'delete-recording-only'])
      expect(screen.getByTestId(id)).toHaveAttribute('aria-disabled', 'true');
    await fireEvent.click(screen.getByTestId('delete-this-session'));
    await waitFor(() => expect(ondelete).toHaveBeenCalledWith('session'));
    unmount();
    render(SessionMenu, { session: b, ondelete });
    await open();
    await fireEvent.click(screen.getByTestId('delete-recording-only'));
    await waitFor(() => expect(ondelete).toHaveBeenLastCalledWith('recording'));
  });
  it('says what goes and what stays, and deletes only after the confirmation', async () => {
    await saveSession(a);
    const { component } = render(SessionDelete, { session: a });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    component.ask('recording');
    await screen.findByRole('alertdialog', { name: 'Delete this recording?' });
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'Its numbers are kept',
    );
    await fireEvent.click(
      screen.getByRole('button', { name: 'Keep recording' }),
    );
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(await listSessions()).toHaveLength(1);
    component.ask('session');
    await screen.findByRole('alertdialog', { name: 'Delete this session?' });
    await fireEvent.click(
      screen.getByRole('button', { name: 'Delete session' }),
    );
    await waitFor(async () => expect(await listSessions()).toHaveLength(0));
    await waitFor(() => expect(location.hash).toBe('#/progress'));
    location.hash = '';
  });
});

describe('SessionHeader', () => {
  const common = {
    session: a,
    checks: checkSummary(a),
    checksOpen: false,
    onchecks: noop,
    oncompare: noop,
    onnew: noop,
  };
  it('a saved session: its place, the way back, both chips', async () => {
    const onchecks = vi.fn();
    const oncompare = vi.fn();
    render(SessionHeader, {
      ...common,
      place: placeOf([b, a], 'a'),
      fresh: false,
      compareOpen: true,
      onchecks,
      oncompare,
    });
    expect(screen.getByText(/Session 1 of 2/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to Progress' }),
    ).toHaveAttribute('href', '#/progress');
    await fireEvent.click(screen.getByTestId('checks-chip'));
    await fireEvent.click(screen.getByTestId('compare-chip'));
    expect(onchecks).toHaveBeenCalledOnce();
    expect(oncompare).toHaveBeenCalledOnce();
    expect(screen.getByTestId('compare-chip')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });
  it('a new result: New recording, and no list to move in', async () => {
    const onnew = vi.fn();
    render(SessionHeader, { ...common, place: null, fresh: true, onnew });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Your result today',
    );
    expect(screen.queryByRole('group', { name: 'Sessions' })).toBeNull();
    expect(screen.queryByTestId('session-menu')).toBeNull();
    expect(screen.queryByTestId('compare-chip')).toBeNull();
    await fireEvent.click(screen.getByTestId('new-recording'));
    expect(onnew).toHaveBeenCalledOnce();
  });
});

describe('ComparePanel', () => {
  it('has a line for pitch and one for resonance', () => {
    render(ComparePanel, {
      pair: { from: a, to: b, other: b, label: 'Change to latest' },
    });
    expect(
      screen.getByRole('region', { name: 'Change to latest' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('compare-pitch')).toHaveTextContent('Pitch');
    expect(screen.getByTestId('compare-resonance')).toHaveTextContent(
      'Resonance',
    );
  });
  it('says why two sessions are not compared', () => {
    const other = { ...b, passage: 'wind' as const };
    render(ComparePanel, {
      pair: { from: a, to: other, other, label: 'Change to latest' },
    });
    expect(screen.getByTestId('compare-nocomp')).toHaveTextContent(
      'Not compared',
    );
    expect(screen.queryByTestId('compare-pitch')).toBeNull();
  });
});

describe('MetricCard', () => {
  const props = {
    metric: 'f0' as const,
    name: 'Pitch',
    icon: AudioLines,
    unit: 'Hz',
    format: (v: number) => v.toFixed(0),
    reference,
    'data-testid': 'pitch',
  };
  it('is named by its measure and says the value, the range and the group', () => {
    render(MetricCard, {
      ...props,
      value: 200,
      ci: [195, 206],
      p90: 260,
      noteName: 'G3',
    });
    const c = screen.getByRole('region', { name: 'Pitch' });
    expect(c).toHaveTextContent('200');
    expect(c).toHaveTextContent('195–206 Hz');
    expect(c).toHaveTextContent('p90 260 Hz');
    expect(c).toHaveTextContent('Female range');
    expect(screen.getByTitle('Nearest note')).toHaveTextContent('G3');
  });
  it('without a value it says what is missing, and shows no range', () => {
    render(MetricCard, {
      ...props,
      value: Number.NaN,
      missing: { headline: 'No pitch', line: 'Too little speech.' },
    });
    expect(screen.getByTestId('pitch-missing')).toHaveTextContent('No pitch');
    expect(screen.getByText('Too little speech.')).toBeInTheDocument();
    expect(screen.queryByTitle('95% range')).toBeNull();
  });
});

describe('RecordingChecks', () => {
  it('says the state of each check in words, and opens from outside', async () => {
    const checks = {
      tiles: [
        { id: 'level', label: 'Level', value: '-20 dB', status: 'ok' },
        { id: 'noise', label: 'Noise', value: '20 dB', status: 'warn' },
        { id: 'agc', label: 'Gain', value: 'not checked', status: 'none' },
      ],
      fine: 1,
      notes: 1,
      attention: true,
    } as unknown as ReturnType<typeof checkSummary>;
    const { component } = render(RecordingChecks, { checks, flags: [] });
    const d = screen.getByTestId('checks');
    expect(d).not.toHaveAttribute('open');
    expect(d.querySelector('summary')).toHaveTextContent('1 note');
    expect(screen.getByTestId('check-level')).toHaveTextContent('fine');
    expect(screen.getByTestId('check-noise')).toHaveTextContent('needs a look');
    expect(screen.getByTestId('check-agc')).not.toHaveTextContent('fine');
    const into = vi.fn();
    Element.prototype.scrollIntoView = into;
    await component.toggle();
    expect(d).toHaveAttribute('open');
    expect(into).toHaveBeenCalledOnce();
    await component.toggle();
    await tick();
    expect(d).not.toHaveAttribute('open');
    expect(into).toHaveBeenCalledOnce();
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });
});

describe('SessionMapCard and HowMeasured', () => {
  it('the map card links to the map and works before the voices are loaded', () => {
    render(SessionMapCard, {
      title: 'On the map',
      href: '#/map?s=a',
      reference: null,
      user: { f0: 200, f0Ci: [195, 206], scale: 1, ci: [0.98, 1.02] },
      youLabel: 'You',
    });
    expect(
      screen.getByRole('region', { name: 'On the map' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore map' })).toHaveAttribute(
      'href',
      '#/map?s=a',
    );
  });
  it('names the number of comparison voices', () => {
    render(HowMeasured, { voices: 1234, passage: a.result.passage });
    expect(screen.getByTestId('how-measured')).toHaveTextContent(
      'The comparison voices are 1234 recordings',
    );
  });
});
