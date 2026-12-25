import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { summarize, type HomeSummary } from '../lib/summary';
import { mkSession } from '../lib/testkit';
import Analysing from './Analysing.svelte';
import FileButton from '../design/FileButton.svelte';
import HomeFirst from './HomeFirst.svelte';
import LatestCard from './LatestCard.svelte';
import { newGoal, withBand } from '../lib/goal';
import SinceCard from './SinceCard.svelte';
import TopBar from '../design/TopBar.svelte';

const a = mkSession('a', '2026-12-01T10:00:00Z', { f0MedianHz: 180 });
const b = mkSession('b', '2026-12-05T10:00:00Z', { f0MedianHz: 200 });
const noop = () => {};

describe('TopBar', () => {
  const props = { recording: false, time: '0:07', settings: false };
  it('the name goes Home; Settings is marked when it is on screen', async () => {
    const onhome = vi.fn();
    const { rerender } = render(TopBar, { ...props, onhome });
    await fireEvent.click(
      screen.getByRole('button', { name: 'Vocalotl, go to Home' }),
    );
    expect(onhome).toHaveBeenCalledOnce();
    const gear = screen.getByRole('link', { name: 'Settings' });
    expect(gear).not.toHaveAttribute('aria-current');
    await rerender({ settings: true });
    expect(gear).toHaveAttribute('aria-current', 'page');
  });
  it('shows the running recording as a status', async () => {
    const { rerender } = render(TopBar, { ...props, onhome: noop });
    expect(screen.queryByRole('status')).toBeNull();
    await rerender({ recording: true });
    expect(screen.getByRole('status')).toHaveTextContent('REC 0:07');
  });
});

describe('Analysing, FileButton and HomeFirst', () => {
  it('says that it is working', () => {
    render(Analysing);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Measuring your recording',
    );
  });
  it('the file link is a labelled audio file input', async () => {
    const onfile = vi.fn();
    render(FileButton, { onfile });
    const input = screen.getByLabelText('Use a file');
    expect(input).toHaveAttribute('accept', 'audio/*');
    await fireEvent.change(input);
    expect(onfile).toHaveBeenCalledOnce();
  });
  it('the first visit starts a recording, with or without the comparison voices', async () => {
    const onrecord = vi.fn();
    render(HomeFirst, { reference: null, onrecord, onfile: noop });
    expect(screen.getByText(/thousands of other voices/)).toBeInTheDocument();
    await fireEvent.click(
      screen.getByRole('button', { name: 'Start recording' }),
    );
    expect(onrecord).toHaveBeenCalledOnce();
  });
});

describe('LatestCard', () => {
  const props = { session: b, goal: null, base: null, reference: null };
  it('shows both numbers and opens the session', async () => {
    const onopen = vi.fn();
    render(LatestCard, { ...props, onopen });
    expect(screen.getByRole('region', { name: /^Latest · / })).toHaveClass(
      'lift',
    );
    expect(screen.getByTestId('home-pitch')).toHaveTextContent('200');
    expect(screen.getByTestId('home-resonance')).toHaveTextContent('100');
    await fireEvent.click(screen.getByRole('button', { name: 'Open session' }));
    expect(onopen).toHaveBeenCalledWith(b);
  });
  it('its legend draws the target as the strip does, filled with a solid edge', () => {
    const goal = withBand(newGoal('mix'), 'f0', 180, 210);
    render(LatestCard, { ...props, goal, onopen: noop });
    const item = screen.getByText('Target').closest('li')!;
    expect(item.querySelector('.band')).toHaveClass('goal');
  });
  it('counts the problems of the recording', () => {
    const session = structuredClone(b);
    session.result.flags = [
      { id: 'x', level: 'problem', title: '', fix: '', effect: '' },
    ] as never;
    render(LatestCard, { ...props, session, onopen: noop });
    expect(screen.getByText(/1 problem\s+in\s+checks/)).toBeInTheDocument();
    expect(screen.queryByText('Checks fine')).toBeNull();
  });
});

describe('SinceCard', () => {
  it('the whole card opens Progress, with the goal row on Home', () => {
    render(SinceCard, {
      sum: summarize([b, a]) as HomeSummary,
      sessions: [b, a],
      goalRow: true,
    });
    expect(screen.getByRole('link', { name: 'Open Progress' })).toHaveAttribute(
      'href',
      '#/progress',
    );
    expect(screen.getByRole('link', { name: 'Set a goal' })).toHaveAttribute(
      'href',
      '#/goal',
    );
  });
  it('two sessions say the change of each part, or why there is none', () => {
    const { unmount } = render(SinceCard, {
      sum: summarize([b, a]) as HomeSummary,
      sessions: [b, a],
    });
    expect(screen.getByTestId('change-pitch')).toHaveTextContent('Pitch');
    expect(screen.getByTestId('change-scale')).toHaveTextContent('Resonance');
    unmount();
    const other = { ...a, passage: 'wind' as const };
    render(SinceCard, {
      sum: summarize([b, other]) as HomeSummary,
      sessions: [b, other],
    });
    expect(screen.getByTestId('change-nocomp')).toHaveTextContent(
      'Not compared',
    );
  });
});
