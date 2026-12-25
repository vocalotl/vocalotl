// Every primitive of the design system: states, keyboard, accessible name, and no answer to the pointer while disabled.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { createRawSnippet, flushSync, tick, type Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Star from '@lucide/svelte/icons/star';
import { startRouter } from '../lib/router.svelte';
import ActionMenu, { type MenuAction } from './ActionMenu.svelte';
import AppNav from './AppNav.svelte';
import Axis from './Axis.svelte';
import Answer from './Answer.svelte';
import Checks from './Checks.svelte';
import Facts from './Facts.svelte';
import ProgressBar from './ProgressBar.svelte';
import VerdictMark from './VerdictMark.svelte';
import BarList from './BarList.svelte';
import ChanceRuler from './ChanceRuler.svelte';
import DotCount from './DotCount.svelte';
import FileButton from './FileButton.svelte';
import Heading from './Heading.svelte';
import IconText from './IconText.svelte';
import Badge from './Badge.svelte';
import Button from './Button.svelte';
import Card from './Card.svelte';
import CardHead from './CardHead.svelte';
import Chip from './Chip.svelte';
import Collapsible from './Collapsible.svelte';
import Choice from './Choice.svelte';
import Dialog from './Dialog.svelte';
import Divided from './Divided.svelte';
import Dock from './Dock.svelte';
import Empty from './Empty.svelte';
import Field from './Field.svelte';
import FirstNext from './FirstNext.svelte';
import Hero from './Hero.svelte';
import Legend from './Legend.svelte';
import Metric from './Metric.svelte';
import Mark from './Mark.svelte';
import NumberField from './NumberField.svelte';
import TextLink from './TextLink.svelte';
import Notice from './Notice.svelte';
import Title from './Title.svelte';
import Timer from './Timer.svelte';
import Phases from './Phases.svelte';
import Passage from './Passage.svelte';
import Line from './Line.svelte';
import PageHead from './PageHead.svelte';
import PassageMark from './PassageMark.svelte';
import PlayButton from './PlayButton.svelte';
import CheckTiles from './CheckTiles.svelte';
import DayGrid from './DayGrid.svelte';
import Wave from './Wave.svelte';
import ChangeRow from './ChangeRow.svelte';
import LikelyRange from './LikelyRange.svelte';
import NoiseBar from './NoiseBar.svelte';
import VoiceStrip from './VoiceStrip.svelte';
import Compare from './Compare.svelte';
import CompareRow from './CompareRow.svelte';
import Note from './Note.svelte';
import Plot from './Plot.svelte';
import Range from './Range.svelte';
import Trend from './Trend.svelte';
import RangeSlider from './RangeSlider.svelte';
import Row from './Row.svelte';
import Tip from './Tip.svelte';
import ConfirmDialog from './ConfirmDialog.svelte';
import FocusHeader from './FocusHeader.svelte';
import GroupMark from './GroupMark.svelte';
import IconBadge from './IconBadge.svelte';
import IconButton from './IconButton.svelte';
import LevelMeter from './LevelMeter.svelte';
import MicPicker from './MicPicker.svelte';
import Segmented from './Segmented.svelte';
import Sheet from './Sheet.svelte';
import StartPicture from './StartPicture.svelte';
import Switch from './Switch.svelte';
import TargetBand from './TargetBand.svelte';
import BandDefs from './BandDefs.svelte';
import Peaks from './Peaks.svelte';
import Cover from './Cover.svelte';
import DataTable from './DataTable.svelte';
import PlotPart from './PlotPart.svelte';
import SidePanel from './SidePanel.svelte';
import Trace from './Trace.svelte';
import Toast from './Toast.svelte';

const text = (t: string) =>
  createRawSnippet(() => ({ render: () => `<span>${t}</span>` }));
const icon = Star as unknown as Component<{
  size?: number;
  'aria-hidden'?: 'true';
}>;
const button = (name: string | RegExp) => screen.getByRole('button', { name });

afterEach(() => vi.useRealTimers());

describe('Button', () => {
  it('is a named button of its variant and size, and its icon is decoration', async () => {
    const onclick = vi.fn();
    render(Button, {
      variant: 'primary',
      size: 'lg',
      icon,
      class: 'mine',
      onclick,
      children: text('Save'),
    });
    const b = button('Save');
    expect(b).toHaveClass('btn', 'primary', 'lg', 'mine');
    expect(b.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    b.focus();
    expect(b).toHaveFocus();
    await fireEvent.click(b);
    expect(onclick).toHaveBeenCalledOnce();
  });
  it('is a link with href', () => {
    render(Button, { href: '#/map', children: text('Map') });
    expect(screen.getByRole('link', { name: 'Map' })).toHaveAttribute(
      'href',
      '#/map',
    );
  });
  it('does nothing while disabled', () => {
    const onclick = vi.fn();
    render(Button, { disabled: true, onclick, children: text('Save') });
    expect(button('Save')).toBeDisabled();
    button('Save').click();
    expect(onclick).not.toHaveBeenCalled();
  });
});

describe('Button record', () => {
  it('is an icon with its words as the name, and the ring shows how far it is', async () => {
    const onclick = vi.fn();
    const { container, rerender } = render(Button, {
      variant: 'record',
      icon,
      onclick,
      children: text('Stop and measure'),
    });
    const b = button('Stop and measure');
    expect(b).toHaveClass('btn', 'record');
    expect(b.querySelector('.sr-only')).toHaveTextContent('Stop and measure');
    expect(container.querySelector('.track')).not.toBeNull();
    expect(container.querySelector('.arc')).toBeNull();
    await fireEvent.click(b);
    expect(onclick).toHaveBeenCalledOnce();
    const drawn = () => {
      const arc = container.querySelector('.arc')!;
      return (
        Number(arc.getAttribute('stroke-dashoffset')) /
        Number(arc.getAttribute('stroke-dasharray'))
      );
    };
    await rerender({ progress: 0.25 });
    expect(drawn()).toBeCloseTo(0.75);
    await rerender({ progress: 3 });
    expect(drawn()).toBe(0);
    await rerender({ cue: true });
    expect(b).toHaveClass('cue');
  });
});

describe('IconButton', () => {
  it('takes its name from the label, and passes its state on', async () => {
    const onclick = vi.fn();
    render(IconButton, {
      icon,
      label: 'Zoom in',
      boxed: true,
      'aria-pressed': 'true',
      onclick,
    });
    const b = button('Zoom in');
    expect(b).toHaveClass('iconbtn', 'boxed');
    expect(b).toHaveAttribute('aria-pressed', 'true');
    await fireEvent.click(b);
    expect(onclick).toHaveBeenCalledOnce();
  });
  it('can be disabled', () => {
    render(IconButton, { icon, label: 'Zoom in', disabled: true });
    expect(button('Zoom in')).toBeDisabled();
  });
  it('is a link with href, with the same name and the round look', () => {
    render(IconButton, { icon, label: 'Next', round: true, href: '#/x' });
    const a = screen.getByRole('link', { name: 'Next' });
    expect(a).toHaveAttribute('href', '#/x');
    expect(a).toHaveClass('iconbtn', 'round');
    expect(a).not.toHaveAttribute('type');
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('disabled is a disabled button, never a link that still works', () => {
    render(IconButton, { icon, label: 'Next', href: '#/x', disabled: true });
    expect(screen.queryByRole('link')).toBeNull();
    expect(button('Next')).toBeDisabled();
  });
  it('shows its name and shortcut as a tooltip when the keyboard reaches it', async () => {
    render(IconButton, { icon, label: 'Zoom in', shortcut: '+' });
    const b = button('Zoom in');
    vi.spyOn(b, 'matches').mockReturnValue(true); // :focus-visible
    b.focus();
    flushSync();
    await waitFor(() => expect(screen.getByText('+')).toBeInTheDocument());
    expect(document.querySelector('.tip')).toHaveTextContent('Zoom in');
  });
});

describe('Metric', () => {
  it('writes name, number, unit and range, and says what the range is', () => {
    const { container } = render(Metric, {
      id: 'm',
      label: 'Pitch',
      value: '192',
      unit: 'Hz',
      range: '170–216 Hz',
      verdict: { groups: ['female'], text: 'Female range' },
    });
    expect(container.querySelector('#m')).toHaveTextContent('Pitch');
    expect(container.querySelector('.top')).toHaveTextContent(
      '192 Hz Female range',
    );
    expect(container.querySelector('.rg')).toHaveTextContent(
      '95% range 170–216 Hz',
    );
    expect(container.querySelector('.metric')).toHaveClass('lg');
    expect(container.querySelector('.verdict')).toHaveClass('f');
  });
  it('without a number says what is missing, and nothing about a range', () => {
    const { container } = render(Metric, {
      label: 'Pitch',
      size: 'md',
      unit: 'Hz',
      range: '170–216 Hz',
      missing: { headline: 'No pitch', line: 'Too little voice.', testid: 'x' },
    });
    expect(screen.getByTestId('x')).toHaveTextContent('No pitch');
    expect(container).toHaveTextContent('Too little voice.');
    expect(container.querySelector('.top, .ci')).toBeNull();
  });
});

describe('Metric as a heading', () => {
  it('its name is one of the page, and a missing value needs no second line', () => {
    const { container } = render(Metric, {
      label: 'Pitch',
      heading: true,
      unit: 'Hz',
      missing: { headline: 'Not measured' },
    });
    expect(
      screen.getByRole('heading', { level: 3, name: 'Pitch' }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll('p')).toHaveLength(1);
  });
});

describe('Card, other grounds', () => {
  it('a tinted and an edged card are still cards', () => {
    const { container } = render(Card, {
      tint: true,
      edge: true,
      pad: 'hero',
      children: text('x'),
    });
    expect(container.querySelector('.card')).toHaveClass(
      'tint',
      'edge',
      'pad-hero',
    );
  });
});

describe('Chip', () => {
  it('toggles; a check stands in for its icon, and the count is part of the name', async () => {
    const { container } = render(Chip, {
      count: 12,
      icon,
      children: text('VCTK'),
    });
    const c = button(/VCTK\s*12/);
    expect(c).toHaveAttribute('aria-pressed', 'false');
    expect(container.querySelector('.lucide-star')).not.toBeNull();
    await fireEvent.click(c);
    expect(c).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('.lucide-star')).toBeNull();
    expect(container.querySelector('.lucide-check')).not.toBeNull();
  });
  it('a group chip carries the mark of its group', () => {
    const { container } = render(Chip, {
      group: 'male',
      children: text('Male'),
    });
    expect(button('Male')).toHaveClass('male');
    expect(container.querySelector('svg path.male')).not.toBeNull();
  });
  it('stays as it is while disabled', async () => {
    render(Chip, { disabled: true, children: text('VCTK') });
    button('VCTK').click();
    await tick();
    expect(button('VCTK')).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('Chip that opens a panel', () => {
  it('says what it opens, whether it is open and how its subject is', async () => {
    const onclick = vi.fn();
    const { container, rerender } = render(Chip, {
      controls: 'panel',
      tone: 'warn',
      onclick,
      children: text('5 of 8 fine'),
    });
    const c = button('5 of 8 fine');
    expect(c).toHaveAttribute('aria-controls', 'panel');
    expect(c).toHaveAttribute('aria-expanded', 'false');
    expect(c).not.toHaveAttribute('aria-pressed');
    expect(c).toHaveClass('opens', 'warn');
    expect(container.querySelector('.lead svg')).not.toBeNull();
    expect(container.querySelector('.lucide-chevron-down')).not.toBeNull();
    await fireEvent.click(c);
    expect(onclick).toHaveBeenCalledOnce();
    await rerender({ open: true });
    expect(c).toHaveAttribute('aria-expanded', 'true');
  });
  it('a plain action has its own icon and no chevron', () => {
    const { container } = render(Chip, {
      controls: 'panel',
      tone: 'more',
      icon,
      children: text('Compare'),
    });
    expect(container.querySelector('.lucide-star')).not.toBeNull();
    expect(container.querySelector('.lucide-chevron-down')).toBeNull();
  });
});

describe('Card', () => {
  it('is a plain box, a landmark with a name, or one link', () => {
    const { container, unmount } = render(Card, {
      class: 'mine',
      children: text('x'),
    });
    expect(container.querySelector('div.card.mine')).not.toBeNull();
    expect(container.querySelector('.lift')).toBeNull();
    unmount();
    const s = render(Card, {
      as: 'section',
      'aria-label': 'Pitch',
      lift: true,
      children: text('x'),
    });
    expect(screen.getByRole('region', { name: 'Pitch' })).toHaveClass('lift');
    s.unmount();
    render(Card, { href: '#/map', children: text('Open the map') });
    expect(screen.getByRole('link', { name: 'Open the map' })).toHaveClass(
      'card',
      'pressable',
    );
  });
});

describe('CardHead', () => {
  it('is a heading of the wanted level, with what follows it at the right edge', () => {
    const { container } = render(CardHead, {
      icon,
      title: 'Pitch',
      id: 'p',
      level: 3,
      gap: 1,
      children: text('note'),
      end: text('more'),
    });
    expect(screen.getByRole('heading', { level: 3, name: 'Pitch' }).id).toBe(
      'p',
    );
    expect(container.querySelector('.card-head')).toHaveClass('gap1');
    expect(container.querySelector('.spacer + span')).toHaveTextContent('more');
  });
  it('leaves no gap at the end without an end', () => {
    const { container } = render(CardHead, { icon, title: 'Pitch' });
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
    expect(container.querySelector('.spacer')).toBeNull();
  });
});

describe('GroupMark, Badge and IconBadge', () => {
  it('a mark is decoration unless it is named', () => {
    const { container, unmount } = render(GroupMark, { group: 'female' });
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(container).toHaveTextContent('');
    unmount();
    render(GroupMark, { group: 'you', label: 'You' });
    expect(screen.getByText('You')).toBeInTheDocument();
  });
  it('a badge keeps its attributes', () => {
    render(Badge, {
      class: 'num',
      title: 'Nearest note',
      children: text('G3'),
    });
    expect(screen.getByTitle('Nearest note')).toHaveClass('badge', 'num');
  });
  it('a status badge has an icon beside its word; a neutral one has none', () => {
    for (const kind of ['ok', 'warn', 'danger'] as const) {
      const { container, unmount } = render(Badge, {
        kind,
        children: text(kind),
      });
      expect(container.querySelector('svg')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
      unmount();
    }
    const { container } = render(Badge, { children: text('Early') });
    expect(container.querySelector('svg')).toBeNull();
  });
  it('an icon badge is decoration', () => {
    const { container } = render(IconBadge, {
      icon: Star,
      name: 'star',
      pulse: true,
    });
    const b = container.querySelector('[data-icon="star"]');
    expect(b).toHaveAttribute('aria-hidden', 'true');
    expect(b).toHaveClass('pulse');
  });
});

describe('Segmented and Switch', () => {
  it('one segment is on, and pressing another moves it', async () => {
    render(Segmented, {
      label: 'Unit',
      value: 'a',
      options: [
        { id: 'a', label: 'Hz' },
        { id: 'b', label: 'Notes', icon },
      ],
    });
    expect(screen.getByRole('group', { name: 'Unit' })).toBeInTheDocument();
    expect(button('Hz')).toHaveAttribute('aria-pressed', 'true');
    await fireEvent.click(button('Notes'));
    expect(button('Hz')).toHaveAttribute('aria-pressed', 'false');
    expect(button('Notes')).toHaveAttribute('aria-pressed', 'true');
  });
  it('a switch is named by its label and toggles, unless disabled', async () => {
    const { unmount } = render(Switch, { label: 'Keep recordings' });
    const s = screen.getByRole('switch', { name: 'Keep recordings' });
    expect(s).toHaveAttribute('aria-checked', 'false');
    await fireEvent.click(s);
    expect(s).toHaveAttribute('aria-checked', 'true');
    unmount();
    render(Switch, { label: 'Keep recordings', disabled: true });
    const off = screen.getByRole('switch');
    expect(off).toBeDisabled();
    off.click();
    await tick();
    expect(off).toHaveAttribute('aria-checked', 'false');
  });
});

describe('Toast', () => {
  it('leaves after its time, but not while the pointer or the focus is on it', async () => {
    vi.useFakeTimers();
    const onclose = vi.fn();
    const onaction = vi.fn();
    render(Toast, {
      message: 'Session deleted',
      action: 'Undo',
      onaction,
      onclose,
      ms: 1000,
    });
    const t = screen.getByRole('status');
    expect(t).toHaveTextContent('Session deleted');
    await fireEvent.click(button('Undo'));
    expect(onaction).toHaveBeenCalledOnce();
    await fireEvent.focusIn(button('Undo'));
    vi.advanceTimersByTime(5000);
    expect(onclose).not.toHaveBeenCalled();
    await fireEvent.focusOut(button('Undo'));
    vi.advanceTimersByTime(1200);
    expect(onclose).toHaveBeenCalledOnce();
  });
});

describe('Collapsible', () => {
  it('is a native disclosure, closed at first', () => {
    const { container } = render(Collapsible, {
      title: 'How this is measured',
      icon,
      children: text('Body'),
    });
    expect(container.querySelector('details')).not.toHaveAttribute('open');
    expect(container.querySelector('summary')).toHaveTextContent(
      'How this is measured',
    );
  });
});

describe('Sheet and ConfirmDialog', () => {
  it('a sheet is a named dialog that Escape and Close close', async () => {
    const { rerender } = render(Sheet, {
      open: true,
      title: 'Start point',
      children: text('Body'),
    });
    await screen.findByRole('dialog', { name: 'Start point' });
    await fireEvent.keyDown(document.activeElement ?? document.body, {
      key: 'Escape',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await rerender({ open: false });
    await rerender({ open: true });
    await fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('a confirmation names the action on both buttons; only one of them does it', async () => {
    const onconfirm = vi.fn();
    render(ConfirmDialog, {
      open: true,
      title: 'Delete this session?',
      body: 'You cannot undo this.',
      confirm: 'Delete session',
      cancel: 'Keep session',
      onconfirm,
      testid: 'del',
    });
    const d = await screen.findByRole('alertdialog', {
      name: 'Delete this session?',
    });
    expect(d).toHaveAccessibleDescription('You cannot undo this.');
    expect(screen.getByTestId('del-yes')).toHaveClass('danger');
    await fireEvent.click(button('Delete session'));
    expect(onconfirm).toHaveBeenCalledOnce();
    await fireEvent.click(button('Keep session'));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(onconfirm).toHaveBeenCalledOnce();
  });
});

describe('ActionMenu and MicPicker', () => {
  const trigger = createRawSnippet<[{ props: Record<string, unknown> }]>(
    (get) => ({
      render: () => '<button type="button">Actions</button>',
      setup: (el) => {
        for (const [k, v] of Object.entries(get().props))
          if (typeof v === 'function' && k.startsWith('on'))
            el.addEventListener(k.slice(2), v as EventListener);
          else if (k === 'id') el.id = String(v);
      },
    }),
  );
  it('opens from the keyboard, skips what is disabled, and runs the chosen action', async () => {
    const run = vi.fn();
    const never = vi.fn();
    const items: MenuAction[] = [
      { label: 'Download', icon, disabled: true, onselect: never },
      {
        label: 'Delete',
        icon,
        danger: true,
        separated: true,
        onselect: run,
        detail: { text: '1.2 MB', testid: 'size' },
        testid: 'delete',
      },
    ];
    render(ActionMenu, { items, trigger });
    expect(screen.queryByRole('menu')).toBeNull();
    button('Actions').focus();
    await fireEvent.keyDown(button('Actions'), { key: 'Enter' });
    await screen.findByRole('menu');
    expect(screen.getByRole('menuitem', { name: 'Download' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    const del = screen.getByTestId('delete');
    expect(del).toHaveClass('menu-item', 'danger');
    expect(screen.getByTestId('size')).toHaveTextContent('1.2 MB');
    await waitFor(() => expect(del).toHaveFocus());
    await fireEvent.keyDown(del, { key: 'Enter' });
    await waitFor(() => expect(run).toHaveBeenCalledOnce());
    expect(never).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  });
  it('the microphone menu marks the one in use, and is off during a take', async () => {
    const onpick = vi.fn();
    const onopen = vi.fn();
    const mics = [
      { id: 'a', label: 'Built-in' },
      { id: 'b', label: 'USB' },
    ];
    const { unmount } = render(MicPicker, {
      label: 'Built-in',
      mics,
      current: 'a',
      onpick,
      onopen,
    });
    await fireEvent.keyDown(button(/Microphone:\s*Built-in/), { key: 'Enter' });
    const on = await screen.findByRole('menuitemradio', { name: 'Built-in' });
    expect(onopen).toHaveBeenCalledOnce();
    expect(on).toHaveAttribute('aria-checked', 'true');
    await fireEvent.click(screen.getByRole('menuitemradio', { name: 'USB' }));
    await waitFor(() => expect(onpick).toHaveBeenCalledWith('b'));
    unmount();
    render(MicPicker, {
      label: 'Built-in',
      mics,
      current: 'a',
      disabled: true,
      onpick,
    });
    expect(screen.getByTestId('mic-picker')).toBeDisabled();
    expect(screen.getByTestId('mic-picker')).toHaveAttribute(
      'title',
      'Finish the take to change microphone',
    );
  });
  it('the microphone keeps its whole name, however long', () => {
    const label = 'Studio condenser microphone on the desk, left side';
    render(MicPicker, {
      label,
      mics: [],
      current: undefined,
      onpick: () => {},
    });
    expect(screen.getByTestId('mic-picker')).toHaveAccessibleName(
      new RegExp(`^Microphone:\\s*${label}$`),
    );
  });
});

describe('FocusHeader', () => {
  it('marks the current step and says which are done', async () => {
    const onclose = vi.fn();
    render(FocusHeader, {
      steps: ['Sound check', 'Read', 'Result'],
      current: 1,
      onclose,
    });
    const steps = screen
      .getAllByRole('listitem')
      .filter((e) => e.classList.contains('st'));
    expect(steps[0]).toHaveTextContent('(done)');
    expect(steps[1]).toHaveAttribute('aria-current', 'step');
    expect(steps[2]).not.toHaveAttribute('aria-current');
    await fireEvent.click(button('Close'));
    expect(onclose).toHaveBeenCalledOnce();
  });
  it('without steps the title is the heading, and Back has its word', () => {
    render(FocusHeader, {
      steps: [],
      title: 'Live',
      closeLabel: 'Back',
      onclose: () => {},
    });
    expect(
      screen.getByRole('heading', { level: 1, name: 'Live' }),
    ).toBeInTheDocument();
    expect(button('Back')).toBeInTheDocument();
  });
});

describe('AppNav', () => {
  it.each(['side', 'tabs'] as const)(
    '%s: Record becomes Stop with the time, and the page on screen is marked',
    async (where) => {
      location.hash = '#/map';
      const stop = startRouter();
      const onrecord = vi.fn();
      const { rerender } = render(AppNav, { where, onrecord });
      await fireEvent.click(button('Record'));
      expect(onrecord).toHaveBeenCalledOnce();
      expect(
        screen
          .getAllByRole('link')
          .filter((l) => l.getAttribute('aria-current') === 'page')
          .map((l) => l.dataset.testid),
      ).toEqual(['nav-map']);
      await rerender({ live: true, time: '0:07' });
      expect(button('Stop · 0:07, recording')).toBeInTheDocument();
      stop();
      location.hash = '#/';
    },
  );
});

describe('Choice', () => {
  const options = [
    { id: 'a', name: 'First', testid: 'a' },
    { id: 'b', name: 'Second', label: 'Second, 2 sessions' },
    { id: 'c', name: 'Third' },
  ];
  const radio = (name: string) => screen.getByRole('radio', { name });
  it.each(['card', 'tile', 'preset', 'row'] as const)(
    '%s: a named radio group with one tab stop, and the arrow keys choose, round the ends too',
    async (look) => {
      const onpick = vi.fn();
      const props = { look, options, onpick, 'aria-label': 'Which' };
      const { rerender } = render(Choice, { ...props, value: 'a' });
      expect(
        screen.getByRole('radiogroup', { name: 'Which' }),
      ).toBeInTheDocument();
      expect(radio('First')).toBeChecked();
      expect(radio('First')).toHaveAttribute('tabindex', '0');
      expect(radio('Third')).toHaveAttribute('tabindex', '-1');
      await fireEvent.click(radio('Second, 2 sessions'));
      expect(onpick).toHaveBeenLastCalledWith('b');
      await rerender({ ...props, value: 'b' });
      expect(radio('Second, 2 sessions')).toBeChecked();
      await fireEvent.keyDown(radio('First'), { key: 'ArrowLeft' });
      expect(onpick).toHaveBeenLastCalledWith('c');
      await waitFor(() => expect(radio('Third')).toHaveFocus());
      await fireEvent.keyDown(radio('Third'), { key: 'ArrowDown' });
      expect(onpick).toHaveBeenLastCalledWith('a');
    },
  );
  it('puts a heading above a group and what belongs to an option under it, and the arrows pass both', async () => {
    const onpick = vi.fn();
    render(Choice, {
      look: 'card',
      options: [
        { id: 'a', name: 'First' },
        { id: 'b', name: 'Second', heading: 'Elsewhere' },
      ],
      value: 'a',
      onpick,
      after: createRawSnippet((o: () => { id: string }) => ({
        render: () => `<button type="button">For ${o().id}</button>`,
      })),
    });
    expect(screen.getByText('Elsewhere')).toBeInTheDocument();
    expect(button('For b')).toBeInTheDocument();
    await fireEvent.keyDown(radio('First'), { key: 'ArrowDown' });
    expect(onpick).toHaveBeenLastCalledWith('b');
    await waitFor(() => expect(radio('Second')).toHaveFocus());
  });
  it('chooses nothing while disabled', async () => {
    const onpick = vi.fn();
    render(Choice, {
      look: 'card',
      options,
      value: 'a',
      onpick,
      disabled: true,
      'aria-label': 'Which',
    });
    expect(screen.getByRole('radiogroup')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(radio('Third')).toBeDisabled();
    radio('Third').click();
    expect(onpick).not.toHaveBeenCalled();
  });
  it('with `press` the arrow keys only move the focus; without a choice the first takes it', async () => {
    const onpick = vi.fn();
    render(Choice, {
      look: 'row',
      options,
      value: undefined,
      onpick,
      press: true,
    });
    expect(radio('First')).toHaveAttribute('tabindex', '0');
    await fireEvent.keyDown(radio('First'), { key: 'ArrowDown' });
    await waitFor(() => expect(radio('Second, 2 sessions')).toHaveFocus());
    expect(onpick).not.toHaveBeenCalled();
  });
});

describe('Dialog', () => {
  it('has its name, its line and its content, and cancel closes it', async () => {
    render(Dialog, {
      open: true,
      title: 'Delete everything?',
      text: 'This cannot be undone.',
      cancel: 'Cancel',
      children: text('What goes'),
      actions: text('Delete'),
    });
    const d = await screen.findByRole('alertdialog', {
      name: 'Delete everything?',
    });
    expect(d).toHaveAccessibleDescription('This cannot be undone.');
    expect(d).toHaveTextContent('What goes');
    await fireEvent.click(button('Cancel'));
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );
  });
  it('stacked: cancel comes last', async () => {
    render(Dialog, {
      open: true,
      title: 'Sign out?',
      cancel: 'Cancel',
      stacked: true,
      actions: text('Sign out'),
    });
    const cancel = await screen.findByRole('button', { name: 'Cancel' });
    expect(cancel.parentElement!.lastElementChild).toBe(cancel);
  });
});

describe('Field', () => {
  it('its label names it; a word to copy is not corrected', () => {
    render(Field, { id: 'x', label: 'Type DELETE', code: true, value: 'D' });
    const input = screen.getByRole('textbox', { name: 'Type DELETE' });
    expect(input).toHaveValue('D');
    expect(input).toHaveAttribute('spellcheck', 'false');
    expect(input).toHaveAttribute('autocapitalize', 'off');
  });
});

describe('TextLink, NumberField', () => {
  it('a link that leaves the app opens a new tab and says so', () => {
    render(TextLink, {
      href: 'https://example.org/',
      kind: 'away',
      children: text('Source'),
    });
    const link = screen.getByRole('link', {
      name: /Source\s*, opens a new tab/,
    });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
  it('the arrow of a link is decoration', () => {
    render(TextLink, { href: '#/', kind: 'back', children: text('Back') });
    const link = screen.getByRole('link', { name: 'Back' });
    expect(link).not.toHaveAttribute('target');
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
  it('a number gives what was typed, and shows the old one after an empty field', async () => {
    const onchange = vi.fn();
    render(NumberField, {
      label: 'From',
      unit: 'Hz',
      value: 185,
      min: 60,
      onchange,
    });
    const input = screen.getByRole('spinbutton', { name: /From/ });
    await fireEvent.change(input, { target: { value: '190' } });
    expect(onchange).toHaveBeenCalledExactlyOnceWith(190);
    await fireEvent.change(input, { target: { value: '' } });
    expect(onchange).toHaveBeenCalledOnce();
    expect(input).toHaveValue(185);
  });
});

describe('PassageMark', () => {
  it('is decoration beside its name, and takes the label as its name alone', async () => {
    const { container, rerender } = render(PassageMark, { id: 'wind' });
    const mark = () => container.querySelector<HTMLElement>('.pmark')!;
    expect(mark()).toHaveAttribute('aria-hidden', 'true');
    expect(mark()).toHaveAttribute('data-passage', 'wind');
    await rerender({ id: 'wind', label: 'North wind' });
    expect(screen.getByRole('img', { name: 'North wind' })).toBe(mark());
  });
  it('follows the text size beside words, and not as the large picture', async () => {
    const { container, rerender } = render(PassageMark, {
      id: 'wind',
      size: 24,
    });
    const mark = () => container.querySelector<HTMLElement>('.pmark')!;
    expect(mark().style.width).toBe('1.5rem');
    await rerender({ id: 'wind', large: true });
    expect(mark().style.width).toBe('36px');
  });
});

describe('the recording screens', () => {
  it('a recording badge has its dot, and a badge can do without an icon', () => {
    const { container } = render(Badge, {
      kind: 'record',
      children: text('Recording'),
    });
    expect(container.querySelector('.rec-mark')).not.toBeNull();
    const plain = render(Badge, {
      kind: 'warn',
      icon: false,
      children: text('Too loud'),
    });
    expect(plain.container.querySelector('svg')).toBeNull();
  });
  it('a warn picture is 72 px; a hero takes its size from the style sheet', () => {
    const warn = render(IconBadge, { icon, name: 'a', tone: 'warn' });
    const w = warn.container.querySelector<HTMLElement>('.badge')!;
    expect(w).toHaveClass('warn');
    expect(w.style.width).toBe('72px');
    const hero = render(IconBadge, { icon, name: 'b', hero: true });
    const h = hero.container.querySelector<HTMLElement>('.badge')!;
    expect(h).toHaveClass('hero');
    expect(h.style.width).toBe('');
  });
  it('a tile counts up to five dots, then writes the number', () => {
    render(Choice, {
      look: 'tile',
      options: [
        { id: 'a', name: 'Never', count: 0 },
        { id: 'b', name: 'Twice', count: 2 },
        { id: 'c', name: 'Often', count: 12 },
      ],
      value: 'a',
      onpick: () => {},
    });
    const dots = (name: RegExp) =>
      screen.getByRole('radio', { name }).querySelector('.count')!;
    expect(dots(/Never/)).toHaveClass('none');
    expect(dots(/Never/).querySelectorAll('i')).toHaveLength(1);
    expect(dots(/Twice/).querySelectorAll('i')).toHaveLength(2);
    expect(dots(/Often/)).toHaveTextContent('12');
  });
  it('the level meter names its zones, or a caption and the zone at hand', async () => {
    const zones = render(LevelMeter, { level: 0.5, scale: true });
    expect(zones.container.querySelector('.scale')).toHaveTextContent(
      /Too quiet\s*Good\s*Too loud/,
    );
    zones.unmount();
    const { container, rerender } = render(LevelMeter, {
      level: 0.9,
      zone: 'loud',
      caption: 'Level',
    });
    expect(container.querySelector('.zone')).toBeNull();
    expect(container.querySelector('.scale')).toHaveTextContent('Level');
    await rerender({ word: 'Too loud' });
    expect(container.querySelector('.zone')).toHaveClass('loud');
    expect(container.querySelector('.scale')!.textContent!.trim()).toBe(
      'Too loud',
    );
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '0.9');
  });
  it('an amount against a need is one picture with words', () => {
    const { container } = render(LevelMeter, {
      level: 0.38,
      need: 0.8,
      amount: { name: 'Words heard', value: '38 of 100' },
      label: '38 of 100 words heard; 80 needed.',
    });
    expect(
      screen.getByRole('img', { name: '38 of 100 words heard; 80 needed.' }),
    ).toHaveTextContent('Words heard38 of 100');
    expect(container.querySelector<HTMLElement>('.fill')!.style.width).toBe(
      '38%',
    );
    expect(container.querySelector<HTMLElement>('.tick')!.style.left).toBe(
      '80%',
    );
  });
  it('phases mark what is done and what runs, and pass their name on', () => {
    const { container } = render(Phases, {
      phases: [
        { name: 'One', icon },
        { name: 'Two', icon },
        { name: 'Three', icon },
      ],
      current: 1,
      fraction: 0.4,
      role: 'progressbar',
      'aria-label': 'Check',
    });
    expect(
      screen.getByRole('progressbar', { name: 'Check' }),
    ).toBeInTheDocument();
    const [one, two, three] = container.querySelectorAll('.ph');
    expect(one).toHaveClass('done');
    expect(two).toHaveClass('now');
    expect(two.querySelector<HTMLElement>('.fill')!.style.width).toBe('40%');
    expect(three).not.toHaveClass('done');
    expect(three).not.toHaveClass('now');
  });
  it('the time is not read aloud, and its note can say what to do', async () => {
    const { container, rerender } = render(Timer, {
      time: '0:05',
      note: 'about 0:30',
    });
    expect(container.querySelector('.time')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    await rerender({ note: 'Stop first', strong: true });
    expect(screen.getByText('Stop first')).toHaveClass('first');
  });
  it('a title is the h1 of a screen or the h2 of a card', () => {
    render(Title, {
      size: 'card',
      tabindex: '-1',
      children: text('Too short'),
    });
    expect(
      screen.getByRole('heading', { level: 1, name: 'Too short' }),
    ).toHaveAttribute('tabindex', '-1');
    render(Title, { size: 'section', children: text('Keep progress') });
    expect(
      screen.getByRole('heading', { level: 2, name: 'Keep progress' }),
    ).toBeInTheDocument();
  });
  it('a line and a passage hold their words', () => {
    render(Line, {
      icon,
      warn: true,
      role: 'status',
      children: text('Failed'),
    });
    expect(screen.getByRole('status')).toHaveClass('warn');
    render(Passage, { 'data-testid': 'p', children: text('Read this') });
    expect(screen.getByTestId('p').tagName).toBe('BLOCKQUOTE');
  });
});

describe('PlayButton', () => {
  it('says what it plays and whether it does; the time left is for the eye', async () => {
    const onclick = vi.fn();
    render(PlayButton, {
      label: 'Stop voice: yours',
      on: true,
      progress: 0.25,
      left: '3 s left',
      failed: true,
      onclick,
    });
    const b = button('Stop voice: yours');
    expect(b).toHaveAttribute('aria-pressed', 'true');
    expect(b).toHaveAttribute('data-progress', '0.250');
    expect(screen.getByText('3 s left')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('not available');
    await fireEvent.click(b);
    expect(onclick).toHaveBeenCalledOnce();
  });
});

describe('Row, Notice, Empty', () => {
  it('a row shows its words and its control, in a list as an item', () => {
    render(Row, {
      as: 'li',
      icon,
      title: 'Export',
      text: 'All sessions',
      children: text('Go'),
    });
    expect(screen.getByRole('listitem')).toHaveTextContent(
      /Export\s*All sessions\s*Go/,
    );
  });
  it('a notice takes the role it is given, and its icon is decoration', () => {
    render(Notice, { icon, role: 'alert', children: text('Lost') });
    expect(screen.getByRole('alert')).toHaveTextContent('Lost');
    expect(screen.getByRole('alert').querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
  it('an empty state says what will stand there and brings it', () => {
    render(Empty, {
      icon,
      name: 'star',
      title: 'No sessions yet.',
      text: 'Record twice.',
      children: text('New recording'),
    });
    expect(screen.getByText('No sessions yet.')).toBeInTheDocument();
    expect(screen.getByText('New recording')).toBeInTheDocument();
  });
});

describe('Hero, FirstNext', () => {
  it('is a section named by its title, and the example is decoration', () => {
    const { container } = render(Hero, {
      id: 'h',
      title: 'Compare',
      lead: 'Read a passage.',
      icon,
      name: 'star',
      caption: 'Example',
      pills: text('Local'),
      actions: text('Start'),
      example: text('A map'),
    });
    expect(screen.getByRole('region', { name: 'Compare' })).toHaveTextContent(
      /Local.*Compare.*Read a passage\..*Start/s,
    );
    expect(container.querySelector('.preview')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(container.querySelector('[data-icon="star"]')).not.toBeNull();
  });
  it('says the first one and the next, and draws your mark', () => {
    const { container } = render(FirstNext, {
      first: { name: 'First', text: '2 December' },
      next: { name: 'Next', text: 'Another day' },
    });
    expect(container).toHaveTextContent(
      /First\s*2 December.*Next\s*Another day/,
    );
    expect(container.querySelector('.you')).not.toBeNull();
  });
});

describe('Answer, Checks, Facts, ProgressBar, VerdictMark', () => {
  it('an answer keeps the element and size asked for', () => {
    const { container } = render(Answer, {
      size: 'sm',
      as: 'b',
      children: text('193 Hz'),
    });
    expect(container.querySelector('b')).toHaveClass('answer', 'answer-sm');
  });
  it('a check that failed says so and has its own icon', () => {
    render(Checks, {
      label: 'What was checked',
      rows: [
        { ok: true, label: 'Volume', value: 'Fine' },
        { ok: false, label: 'Noise', value: '12 dB' },
      ],
    });
    const [ok, bad] = screen.getAllByRole('listitem');
    expect(ok).not.toHaveClass('bad');
    expect(bad).toHaveClass('bad');
    expect(bad).toHaveTextContent('Noise12 dB');
    expect(bad!.querySelector('svg')).toHaveClass('lucide-triangle-alert');
  });
  it('facts are a list of names and values', () => {
    render(Facts, { rows: [['Pull', 'Small']] });
    expect(screen.getByRole('term')).toHaveTextContent('Pull');
    expect(screen.getByRole('definition')).toHaveTextContent('Small');
  });
  it('a progress bar fills by the share done', () => {
    render(ProgressBar, { label: 'Answers given', value: 2, max: 8 });
    const bar = screen.getByRole('progressbar', { name: 'Answers given' });
    expect(bar).toHaveAttribute('aria-valuenow', '2');
    expect(bar.querySelector('span')!.style.width).toBe('25%');
  });
  it('a verdict tile says what kind it is', () => {
    const { container } = render(VerdictMark, { icon, clear: true, size: 32 });
    const t = container.querySelector<HTMLElement>('.verdict-mark')!;
    expect(t).toHaveClass('clear');
    expect(t).not.toHaveClass('dashed');
    expect(t.style.getPropertyValue('--sz')).toBe('32px');
  });
  it('a warning badge is told apart', () => {
    const { container } = render(IconBadge, {
      icon,
      name: 'star',
      size: 56,
      tone: 'warn',
    });
    expect(container.querySelector('.badge')).toHaveClass('warn');
  });
});

describe('the variants of Settings', () => {
  it('a group heading is told apart', () => {
    render(Heading, { size: 'group', children: text('Delete') });
    expect(screen.getByRole('heading', { level: 2 })).toHaveClass('h-group');
  });
  it('an edged segmented control says so', () => {
    const { container } = render(Segmented, {
      label: 'Show',
      edged: true,
      value: 'a',
      options: [{ id: 'a', label: 'A' }],
    });
    expect(container.querySelector('.wrap')).toHaveClass('edged');
  });
  it('the line over a list is short and shaded', () => {
    const { container } = render(Row, { sub: true, title: '3 items' });
    expect(container.querySelector('.ds-row')).toHaveClass('sub', 'short');
  });
  it('a file button of a row opens the chooser and hands over the file', async () => {
    const onfile = vi.fn();
    render(FileButton, {
      look: 'button',
      label: 'Import',
      accept: '.json',
      inputLabel: 'Import file',
      testid: 'import-input',
      onfile,
    });
    const input = screen.getByTestId('import-input');
    const click = vi.spyOn(input, 'click');
    await fireEvent.click(button('Import'));
    expect(click).toHaveBeenCalledOnce();
    await fireEvent.change(input);
    expect(onfile).toHaveBeenCalledOnce();
    expect(input).toHaveAttribute('accept', '.json');
  });
});

describe('Heading, IconText', () => {
  it('is a heading of its level and size, with what the screen adds', () => {
    render(Heading, {
      level: 3,
      size: 'minor',
      id: 'h',
      children: text('Pitch'),
    });
    const h = screen.getByRole('heading', { level: 3, name: 'Pitch' });
    expect(h).toHaveClass('heading', 'h-minor');
    expect(h).toHaveAttribute('id', 'h');
  });
  it('the icon is decoration beside the words', () => {
    const { container } = render(IconText, {
      icon,
      as: 'p',
      size: 'lg',
      tone: 'muted',
      children: text('Not known'),
    });
    const p = container.querySelector('p.icontext.size-lg.quiet-icon')!;
    expect(p).toHaveTextContent('Not known');
    expect(p.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('BarList, ChanceRuler, DotCount', () => {
  const rows = [
    { label: 'One', text: '4 %', value: 4 },
    { label: 'Two', text: '9 %', value: 9, weak: true },
  ];
  it('each bar says its figure, and the weakest says so', () => {
    const { container } = render(BarList, { max: 10, rows });
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual([
      expect.stringContaining('4 %'),
      expect.stringContaining('Weakest'),
    ]);
    expect(
      [...container.querySelectorAll('i')].map((i) => i.style.width),
    ).toEqual(['40%', '90%']);
    expect(container.querySelector('.inline')).toBeNull();
  });
  it('inline is the same list, small', () => {
    const { container } = render(BarList, { max: 10, rows, inline: true });
    expect(container.querySelector('ul.bars.inline')).not.toBeNull();
  });
  it('the ruler and the dots are drawings: the words beside them say it', () => {
    const ruler = render(ChanceRuler, { lo: -3, hi: 3, max: 6, unit: 'dB' });
    const span = ruler.container.querySelector<HTMLElement>('.s')!;
    expect([span.style.left, span.style.right]).toEqual(['25%', '25%']);
    const dots = render(DotCount, { n: 10, on: 7 });
    expect(dots.container.querySelectorAll('i.o')).toHaveLength(3);
    for (const c of [ruler.container, dots.container])
      expect(c.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Row and TextLink in their other looks', () => {
  it('a link row is one link with its words', () => {
    render(Row, { href: '#/map', list: true, title: 'Map', text: 'Voices' });
    const a = screen.getByRole('link', { name: /Map\s*Voices/ });
    expect(a).toHaveClass('ds-row', 'link');
  });
  it('a link in a sentence', () => {
    render(TextLink, { href: '#/map', kind: 'inline', children: text('here') });
    expect(screen.getByRole('link', { name: 'here' })).toHaveClass('inline');
  });
});

describe('PageHead, Dock', () => {
  it('the way back stands above, and the heading can take the focus', () => {
    render(PageHead, {
      title: 'Pitch',
      back: { href: '#/accuracy', label: 'How accurate is it?' },
    });
    expect(
      screen.getByRole('link', { name: 'How accurate is it?' }),
    ).toHaveAttribute('href', '#/accuracy');
    const h = screen.getByRole('heading', { level: 1 });
    h.focus();
    expect(h).toHaveFocus();
  });
  it('one h1 with the line beside it', () => {
    render(PageHead, { title: 'Progress', sub: '3 sessions' });
    expect(
      screen.getByRole('heading', { level: 1, name: 'Progress' }),
    ).toBeInTheDocument();
    expect(screen.getByText('3 sessions')).toBeInTheDocument();
  });
  it('the dock is a named region, its row above comes first', () => {
    render(Dock, {
      label: 'Controls',
      above: text('Save'),
      children: text('Stop'),
    });
    expect(screen.getByRole('region', { name: 'Controls' })).toHaveTextContent(
      /Save\s*Stop/,
    );
  });
  it('a tight dock says so, for the smallest phones', () => {
    render(Dock, { label: 'Take', tight: true, children: text('Stop') });
    expect(screen.getByRole('region', { name: 'Take' })).toHaveClass('tight');
  });
});

describe('Legend, Mark, Tip', () => {
  it('a card head can put what belongs to the title under it', () => {
    const { container } = render(CardHead, {
      title: 'Heard as',
      under: true,
      children: text('Experimental'),
    });
    expect(container.querySelector('.with h2')).toHaveTextContent('Heard as');
    expect(container.querySelector('.with')).toHaveTextContent('Experimental');
  });
  it('a card head can keep what is at its end whole', () => {
    const { container } = render(CardHead, {
      title: 'Where',
      endWhole: true,
      end: text('Explore map'),
    });
    expect(container.querySelector('.card-head')).toHaveClass('whole');
    expect(container.querySelector('.last')).toHaveTextContent('Explore map');
  });
  it('a legend whose lines lie close says so', () => {
    const { container } = render(Legend, { close: true, children: text('x') });
    expect(container.querySelector('ul')).toHaveClass('close');
  });
  it('a legend is a list, and a mark is decoration', () => {
    render(Legend, {
      'aria-label': 'Legend',
      children: createRawSnippet(() => ({ render: () => '<li>Start</li>' })),
    });
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent(
      'Start',
    );
    const { container } = render(Mark, { kind: 'target' });
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
  it('a tip says how its session opens', () => {
    render(Tip, {
      x: 1,
      y: 2,
      open: 'tap again',
      role: 'status',
      children: text('200 Hz'),
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      /200 Hz\s*Open session\s*tap again/,
    );
  });
});

describe('LevelMeter', () => {
  it('the meter gives its level in steps of 5%, inside 0 to 1', async () => {
    const { rerender } = render(LevelMeter, { level: 0.52, zone: 'good' });
    const m = screen.getByRole('meter', { name: 'Input level' });
    expect(m).toHaveAttribute('aria-valuenow', '0.5');
    await rerender({ level: 3 });
    expect(m).toHaveAttribute('aria-valuenow', '1');
  });
});

describe('RangeSlider', () => {
  const thumb = (name: string) => screen.getByRole('slider', { name });
  const two = (lo: number, hi: number) => [
    { id: 'lo', value: lo, label: 'Lower end', text: `${lo} Hz` },
    { id: 'hi', value: hi, label: 'Upper end', text: `${hi} Hz` },
  ];
  const press = (name: string, key: string, shiftKey = false) =>
    fireEvent.keyDown(thumb(name), { key, shiftKey });

  it('says what each thumb is and holds, and moves it by the keys', async () => {
    const onchange = vi.fn();
    render(RangeSlider, {
      thumbs: two(180, 220),
      min: 100,
      max: 300,
      big: 5,
      y: 0,
      onchange,
    });
    const lo = thumb('Lower end');
    expect(lo).toHaveAttribute('aria-valuetext', '180 Hz');
    expect(lo).toHaveAttribute('aria-valuemin', '100');
    expect(lo).toHaveAttribute('aria-valuemax', '300');
    expect(lo).toHaveAttribute('tabindex', '0');
    expect(lo.style.left).toBe('40%');
    for (const [key, shift, to] of [
      ['ArrowRight', false, 181],
      ['ArrowDown', false, 179],
      ['ArrowUp', true, 185],
      ['PageDown', false, 175],
      ['Home', false, 100],
    ] as const) {
      await press('Lower end', key, shift);
      expect(onchange, key).toHaveBeenLastCalledWith('lo', to);
    }
    await press('Upper end', 'End');
    expect(onchange).toHaveBeenLastCalledWith('hi', 300);
    expect(await press('Upper end', 'a')).toBe(true);
  });
  it('keeps the two thumbs apart and says nothing when nothing moved', async () => {
    const onchange = vi.fn();
    render(RangeSlider, {
      thumbs: two(1.02, 1.04),
      min: 0.9,
      max: 1.1,
      step: 0.01,
      gap: 0.02,
      y: 0,
      onchange,
    });
    await press('Lower end', 'ArrowRight');
    await press('Upper end', 'ArrowLeft');
    expect(onchange).not.toHaveBeenCalled();
    await press('Upper end', 'End');
    expect(onchange).toHaveBeenLastCalledWith('hi', 1.1);
    await press('Lower end', 'PageUp');
    expect(onchange).toHaveBeenCalledOnce();
  });
  it('a dragged thumb follows the pointer on the scale it is given, until it is let go', async () => {
    const onchange = vi.fn();
    const onhold = vi.fn();
    const { container } = render(RangeSlider, {
      thumbs: two(180, 220),
      min: 100,
      max: 300,
      y: 0,
      position: (v: number) => (v - 100) / 200,
      valueAt: (share: number) => 100 + share * 200,
      onchange,
      onhold,
    });
    const track = container.querySelector<HTMLElement>('.rangeslider')!;
    track.getBoundingClientRect = () => ({ left: 10, width: 400 }) as DOMRect;
    const lo = thumb('Lower end');
    lo.setPointerCapture = vi.fn();
    const at = (type: string, clientX: number) =>
      lo.dispatchEvent(new MouseEvent(type, { clientX, bubbles: true }));
    at('pointerdown', 170);
    expect(onhold).toHaveBeenLastCalledWith(true);
    at('pointermove', 110);
    expect(onchange).toHaveBeenLastCalledWith('lo', 150);
    at('pointerup', 110);
    expect(onhold).toHaveBeenLastCalledWith(false);
    at('pointermove', 210);
    expect(onchange).toHaveBeenCalledOnce();
    // two thumbs: a press beside them moves neither
    track.dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 60, bubbles: true }),
    );
    expect(onchange).toHaveBeenCalledOnce();
  });
  it('one thumb goes to where the drawing is pressed', () => {
    const onchange = vi.fn();
    const { container } = render(RangeSlider, {
      thumbs: [{ id: 'at', value: 0, label: 'Position', text: '0 s' }],
      min: 0,
      max: 20,
      y: 0,
      onchange,
    });
    const track = container.querySelector<HTMLElement>('.rangeslider')!;
    track.getBoundingClientRect = () => ({ left: 0, width: 200 }) as DOMRect;
    thumb('Position').setPointerCapture = vi.fn();
    track.dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 50, bubbles: true }),
    );
    expect(onchange).toHaveBeenCalledExactlyOnceWith('at', 5);
    expect(thumb('Position')).toHaveFocus();
  });
  it('disabled takes neither focus, keys nor pointer', async () => {
    const onchange = vi.fn();
    render(RangeSlider, {
      thumbs: two(180, 220),
      min: 100,
      max: 300,
      y: 0,
      disabled: true,
      onchange,
    });
    const lo = thumb('Lower end');
    expect(lo).toHaveAttribute('aria-disabled', 'true');
    expect(lo).toHaveAttribute('tabindex', '-1');
    await press('Lower end', 'ArrowRight');
    lo.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(onchange).not.toHaveBeenCalled();
  });
});

describe('TargetBand', () => {
  it.each(['band', 'area', 'near'] as const)(
    '%s is a box where it is put',
    (look) => {
      const { container } = render(TargetBand, {
        look,
        x: 1,
        y: 2,
        width: 30,
        height: 24,
        'data-testid': 't',
      });
      const r = container.querySelector('rect')!;
      expect(r).toHaveClass(look);
      expect(r).toHaveAttribute('width', '30');
      expect(r).toHaveAttribute('data-testid', 't');
    },
  );
  it.each([
    [40, 'M80 12L90 20L80 28'],
    [-40, 'M20 12L10 20L20 28'],
  ])('the way to go points where it goes (%i)', (width, d) => {
    const { container } = render(TargetBand, {
      look: 'toward',
      x: 50,
      y: 20,
      width,
    });
    expect(container.querySelector('path')).toHaveAttribute('d', d);
  });
});

describe('Axis', () => {
  it.each(['grid', 'rule', 'track'] as const)('%s is a line', (part) => {
    const { container } = render(Axis, { part, x1: 1, x2: 9, y1: 2, y2: 2 });
    const l = container.querySelector('line')!;
    expect(l).toHaveClass(part);
    expect(l).toHaveAttribute('x2', '9');
  });
  it('words in a drawing of fixed size say so', () => {
    const { container } = render(Axis, { part: 'tick', fixed: true });
    expect(container.querySelector('text')).toHaveClass('fixed');
  });
  it.each(['tick', 'name', 'note'] as const)('%s is words', (part) => {
    const { container } = render(Axis, {
      part,
      x: 3,
      y: 4,
      'text-anchor': 'end',
      'data-testid': 't',
      children: createRawSnippet(() => ({
        render: () => '<tspan>200</tspan>',
      })),
    });
    const t = container.querySelector('text')!;
    expect(t).toHaveClass(part);
    expect(t).toHaveTextContent('200');
    expect(t).toHaveAttribute('text-anchor', 'end');
    expect(t).toHaveAttribute('data-testid', 't');
  });
});

describe('variants for the goal screens', () => {
  const two = [
    { id: 'a', label: 'Keep', testid: 'aim-a' },
    { id: 'b', label: 'Raise' },
  ];
  it('a radio segmented control: one tab stop, arrows choose and take the focus', async () => {
    const onpick = vi.fn();
    render(Segmented, {
      label: 'Aim',
      options: two,
      value: 'a',
      radio: true,
      onpick,
    });
    expect(screen.getByRole('radiogroup', { name: 'Aim' })).toBeInTheDocument();
    const keep = screen.getByRole('radio', { name: 'Keep' });
    const raise = screen.getByRole('radio', { name: 'Raise' });
    expect(keep).toBeChecked();
    expect(keep).not.toHaveAttribute('aria-pressed');
    expect(keep).toHaveAttribute('data-testid', 'aim-a');
    expect(raise).toHaveAttribute('tabindex', '-1');
    await fireEvent.keyDown(keep, { key: 'ArrowLeft' });
    expect(onpick).toHaveBeenLastCalledWith('b');
    await waitFor(() => expect(raise).toHaveFocus());
    expect(raise).toBeChecked();
  });
  it('without `radio` its buttons are pressed, and the arrows leave them', async () => {
    const onpick = vi.fn();
    render(Segmented, { label: 'View', options: two, value: 'a', onpick });
    expect(button('Keep')).toHaveAttribute('aria-pressed', 'true');
    await fireEvent.keyDown(button('Keep'), { key: 'ArrowRight' });
    expect(onpick).not.toHaveBeenCalled();
  });
  it('a plain badge keeps its icon and words', () => {
    const { container } = render(Badge, {
      plain: true,
      kind: 'ok',
      children: text('In target'),
    });
    const b = container.querySelector('.badge')!;
    expect(b).toHaveClass('plain', 'ok');
    expect(b.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
  it('a row with href is one link with its name', () => {
    render(Row, { href: '#/goal', icon, title: 'Set a goal' });
    expect(screen.getByRole('link', { name: 'Set a goal' })).toHaveAttribute(
      'href',
      '#/goal',
    );
  });
  it('an icon tile has its own size', () => {
    const { container } = render(IconBadge, {
      icon,
      name: 'star',
      tile: 'quiet',
    });
    const t = container.querySelector<HTMLElement>('.badge')!;
    expect(t).toHaveClass('tile', 'quiet');
    expect(t.style.width).toBe('');
  });
  it('an icon button that fills says so', () => {
    render(IconButton, {
      icon,
      label: 'Favourite',
      fill: true,
      'aria-pressed': 'true',
    });
    expect(button('Favourite')).toHaveClass('iconbtn', 'fill');
  });
  it('a number given as text keeps its decimals', () => {
    render(NumberField, { label: 'From', value: '3.0', onchange: vi.fn() });
    expect(screen.getByRole<HTMLInputElement>('spinbutton').value).toBe('3.0');
  });
  it('a divided list can be a ul', () => {
    const { container } = render(Divided, { as: 'ul', children: text('One') });
    expect(container.querySelector('ul.divided')).not.toBeNull();
  });
  it('a divided list holds its things, and a start picture is decoration', () => {
    render(Divided, { role: 'list', children: text('One') });
    expect(screen.getByRole('list')).toHaveTextContent('One');
    for (const kind of ['higher', 'lower', 'mix', 'custom'] as const) {
      const { container } = render(StartPicture, { kind });
      expect(container.querySelector('svg')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
    }
  });
});

describe('Mark in a chart', () => {
  const at = (props: Record<string, unknown>) =>
    render(Mark, { x: 50, y: 40, ...props } as never).container;
  it('your diamond is where it is put, hollow where it is not compared', () => {
    const now = at({ kind: 'you', 'data-testid': 'now' });
    expect(now.querySelector('path')).toHaveAttribute(
      'd',
      'M50 35l5 5l-5 5l-5 -5Z',
    );
    expect(now.querySelector('path')).toHaveClass('you');
    expect(now.querySelector('path')).toHaveAttribute('data-testid', 'now');
    expect(at({ kind: 'you', hollow: true }).querySelector('path')).toHaveClass(
      'not-you',
    );
  });
  it('your range is a box, or a line without a height', () => {
    expect(
      at({ kind: 'you-range', width: 20, height: 8 }).querySelector('rect'),
    ).toHaveAttribute('rx', '4');
    const line = at({ kind: 'you-range', width: 20 }).querySelector('line')!;
    expect(line).toHaveAttribute('x2', '70');
  });
  it('a voice moved aside has a line to where it is', () => {
    const c = at({ kind: 'voice', letter: 'C', from: { x: 1, y: 2 } });
    expect(c.querySelector('[data-testid=leader]')).toHaveAttribute('x1', '1');
    expect(c.querySelector('text')).toHaveTextContent('C');
    expect(at({ kind: 'voice' }).querySelector('line')).toBeNull();
  });
  it('the other shapes stand where they are put', () => {
    expect(at({ kind: 'favourite' }).querySelector('g')).toHaveAttribute(
      'transform',
      'translate(42 32) scale(.6667)',
    );
    expect(at({ kind: 'start' }).querySelector('path')).toHaveClass('past');
    expect(
      at({ kind: 'start-line', height: 32 }).querySelector('line'),
    ).toHaveAttribute('y2', '56');
    expect(at({ kind: 'value' }).querySelector('circle')).toHaveAttribute(
      'cx',
      '50',
    );
    expect(
      at({ kind: 'span', width: 5, height: 6 }).querySelector('rect'),
    ).toHaveAttribute('width', '5');
    expect(
      at({ kind: 'you-label', children: text('You') }).querySelector('g'),
    ).toHaveAttribute('transform', 'translate(50 40)');
  });
});

it('the gallery shows every primitive', () => {
  const dir = import.meta.dirname;
  const gallery = readFileSync(
    join(dir, '../components/Gallery.svelte'),
    'utf8',
  );
  const missing = readdirSync(dir)
    .filter((f) => f.endsWith('.svelte'))
    .filter((f) => !gallery.includes(`<${f.replace('.svelte', '')}`));
  expect(missing).toEqual([]);
});

describe('disabled controls do not answer the pointer', () => {
  // jsdom does not match :hover, so the rules themselves are read.
  const dir = import.meta.dirname;
  const files = readdirSync(dir).filter((f) => f.endsWith('.svelte'));
  it.each(files)('%s', (f) => {
    const src = readFileSync(join(dir, f), 'utf8');
    if (!/\bdisabled\b/.test(src)) return;
    const hovers = [...src.matchAll(/^\s*([^\n{}/]*:hover[^\n{}]*)[,{]/gm)];
    for (const [, selector] of hovers)
      expect(selector).toMatch(/:not\((:disabled|\[disabled\])\)/);
  });
});

describe('Range', () => {
  const session = (top: number, bottom: number) =>
    render(Range, { kind: 'session', x: 9, top, bottom, height: 100 })
      .container;
  it('is a capsule, with an arrow where it leaves the plot', () => {
    const c = session(20, 60);
    expect(c.querySelector('rect')).toHaveAttribute('height', '40');
    expect(c.querySelector('path')).toBeNull();
    expect(session(-5, 130).querySelectorAll('path')).toHaveLength(2);
  });
  it('a spread is two lines in the group colour, or an arrow toward it', () => {
    const spread = (middle: [number, number]) =>
      render(Range, {
        kind: 'spread',
        group: 'male',
        x: 9,
        usual: [10, 90],
        middle,
        height: 100,
      }).container;
    expect(spread([30, 60]).querySelectorAll('line.male')).toHaveLength(2);
    // partly off the plot is still a range, cut at its edge
    expect(spread([80, 130]).querySelector('line.thick')).toHaveAttribute(
      'y2',
      '100',
    );
    expect(spread([-30, 20]).querySelector('path')).toBeNull();
    expect(spread([130, 160]).querySelector('path')).toHaveClass(
      'chev',
      'male',
    );
  });
});

describe('Trend', () => {
  it.each(['line', 'small', 'ghost', 'area'] as const)(
    '%s is a path',
    (part) => {
      const { container } = render(Trend, { part, d: 'M0 0L1 1' });
      expect(container.querySelector('path')).toHaveClass(
        part === 'line' ? 'trend' : part,
      );
    },
  );
  it.each(['guide', 'zero'] as const)('%s is a line', (part) => {
    const { container } = render(Trend, { part, x1: 0, x2: 1, y1: 0, y2: 0 });
    expect(container.querySelector('line')).toHaveClass(part);
  });
  it('a point says when it appears', () => {
    const { container } = render(Trend, { part: 'point', order: 3 });
    expect(container.querySelector('g')!.style.getPropertyValue('--i')).toBe(
      '3',
    );
  });
});

describe('Mark in a time chart', () => {
  const at = (props: Record<string, unknown>) =>
    render(Mark, { x: 50, y: 40, ...props } as never).container
      .firstElementChild!;
  it('draws a session, hollow where it is not compared', () => {
    expect(at({ kind: 'session', r: 7 })).toHaveAttribute('r', '7');
    expect(at({ kind: 'session', r: 7, hollow: true })).toHaveClass('other');
  });
  it('the start line lies across where it has a width', () => {
    const l = at({ kind: 'start-line', width: 30 });
    expect(l).toHaveAttribute('x2', '80');
    expect(l).toHaveAttribute('y2', '40');
  });
  it('centres the square of another microphone', () => {
    expect(at({ kind: 'other-mic-session' })).toHaveAttribute('x', '44');
  });
});

describe('Plot', () => {
  it('is one named stop for the keyboard, and says where a click opens', async () => {
    const onkeydown = vi.fn();
    const { rerender } = render(Plot, {
      'aria-label': 'Pitch over time',
      onkeydown,
      children: text('x'),
    });
    const p = screen.getByRole('group', { name: 'Pitch over time' });
    expect(p).toHaveAttribute('tabindex', '0');
    expect(p).not.toHaveClass('link');
    await fireEvent.keyDown(p, { key: 'ArrowLeft' });
    expect(onkeydown).toHaveBeenCalledOnce();
    await rerender({ link: true });
    expect(p).toHaveClass('link');
  });
});

describe('Note', () => {
  it('is an icon that says nothing and the words beside it', () => {
    const { container } = render(Note, {
      icon: Star,
      children: text('left out'),
      'data-testid': 'n',
    });
    expect(screen.getByTestId('n')).toHaveTextContent('left out');
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
});

describe('Compare', () => {
  it('names itself and what it compares with, on one line or two', async () => {
    const { container, rerender } = render(Compare, {
      label: 'Since last',
      note: 'Dec 1',
      children: text('x'),
    });
    expect(
      screen.getByRole('region', { name: 'Since last' }),
    ).toHaveTextContent('Dec 1');
    expect(container.querySelector('br')).not.toBeNull();
    await rerender({ stacked: true });
    expect(container.querySelector('br')).toBeNull();
  });
  it('a row has its mark, its words and its numbers, and may take both columns', async () => {
    const { container, rerender } = render(CompareRow, {
      mark: text('m'),
      children: text('Pitch'),
    });
    const row = container.querySelector('.compare-row')!;
    expect(row).toHaveTextContent(/m\s*Pitch/);
    expect(row.querySelector('.note')).toBeNull();
    await rerender({ note: '180 → 190 Hz', wide: true });
    expect(row.querySelector('.note')).toHaveTextContent('180 → 190 Hz');
    expect(row).toHaveClass('wide');
  });
});

describe('Card with a cover, and the quiet badge', () => {
  it('draws the one link that covers it, named for where it goes', () => {
    render(Card, {
      lift: true,
      cover: { href: '#/progress', label: 'Open Progress' },
      children: text('x'),
    });
    expect(screen.getByRole('link', { name: 'Open Progress' })).toHaveAttribute(
      'href',
      '#/progress',
    );
  });
  it('a quiet badge stays a circle', () => {
    const { container } = render(IconBadge, {
      icon: Star,
      name: 'star',
      quiet: true,
    });
    expect(container.querySelector('.badge')).toHaveClass('quiet');
    expect(container.querySelector('.badge')).not.toHaveClass('tile');
  });
});

describe('Chip with a picture', () => {
  it('draws the picture in the place of an icon, at touch height', () => {
    render(Chip, {
      lead: text('p'),
      pressed: true,
      children: text('Rainbow'),
    });
    const chip = screen.getByRole('button', { pressed: true });
    expect(chip).toHaveTextContent(/p\s*Rainbow/);
    expect(chip).toHaveClass('pictured');
    expect(chip.querySelector('svg')).toBeNull();
  });
});

describe('CheckTiles', () => {
  it('says in words whether each check is fine, and marks the one to look at', () => {
    render(CheckTiles, {
      tiles: (['ok', 'warn', 'skip'] as const).map((status) => ({
        id: status,
        icon,
        label: status,
        value: '1',
        status,
      })),
    });
    expect(screen.getByTestId('check-ok')).toHaveTextContent('fine');
    expect(screen.getByTestId('check-warn')).toHaveTextContent('needs a look');
    expect(screen.getByTestId('check-warn')).toHaveClass('warn');
    expect(screen.getByTestId('check-skip')).not.toHaveTextContent('fine');
  });
});

describe('Row that opens one thing', () => {
  it('has its words as the link, a chevron at the end and its controls beside', async () => {
    const onclick = vi.fn((e?: Event) => e?.preventDefault());
    const { container, rerender } = render(Row, {
      words: text('Dec 1'),
      picture: text('p'),
      link: { href: '#/x', label: 'Open it', testid: 'o', onclick },
      children: text('200 Hz'),
    });
    const link = screen.getByRole('link', { name: 'Open it' });
    expect(link).toHaveAttribute('href', '#/x');
    await fireEvent.click(link);
    expect(onclick).toHaveBeenCalledOnce();
    const row = container.querySelector('.ds-row')!;
    expect(row).toHaveClass('linked');
    expect(row.querySelector('.ico')).toBeNull();
    expect(row.querySelector('.end .go')).not.toBeNull();
    await rerender({ selected: true });
    expect(row).toHaveClass('is-hover');
  });
});

describe('DayGrid', () => {
  const day = { n: 0, title: 'Mon' };
  it('is a picture, or a group of buttons where days open', async () => {
    const onclick = vi.fn();
    const weeks = [
      [
        { n: 1, label: 'Open Dec 1', tip: 'Dec 1', onclick, latest: true },
        day,
        day,
        day,
        day,
        day,
        { n: 0, future: true },
      ],
    ];
    const { container, rerender } = render(DayGrid, {
      label: 'Days',
      months: ['Dec'],
      weeks,
    });
    expect(screen.getByRole('img', { name: 'Days' })).toBeInTheDocument();
    await rerender({ opens: true });
    expect(screen.getByRole('group', { name: 'Days' })).toBeInTheDocument();
    const b = screen.getByRole('button', { name: 'Open Dec 1' });
    expect(b).toHaveClass('latest');
    await fireEvent.focus(b);
    expect(container.querySelector('.caltip')).toHaveTextContent('Dec 1');
    await fireEvent.blur(b);
    expect(container.querySelector('.caltip')).toBeNull();
    await fireEvent.click(b);
    expect(onclick).toHaveBeenCalledOnce();
    expect(container.querySelector('.day.future')).not.toBeNull();
  });
});

describe('Wave', () => {
  it('draws one bar for each stretch and colours those played', () => {
    const { container } = render(Wave, { peaks: [1, 1, 1, 1], played: 0.5 });
    expect(container.querySelectorAll('rect')).toHaveLength(4);
    expect(container.querySelectorAll('rect.played')).toHaveLength(2);
  });
});

describe('RangeSlider with a line', () => {
  it('moves by its arrow step, not by the step of a drag', async () => {
    const onchange = vi.fn();
    render(RangeSlider, {
      look: 'line',
      y: 28,
      min: 0,
      max: 20,
      step: 0.01,
      arrow: 2,
      thumbs: [{ id: 'at', value: 4, label: 'Place', text: '4 s' }],
      onchange,
    });
    const t = screen.getByRole('slider', { name: 'Place' });
    expect(t).toHaveClass('line');
    await fireEvent.keyDown(t, { key: 'ArrowRight' });
    expect(onchange).toHaveBeenLastCalledWith('at', 6);
  });
});

describe('ChangeRow', () => {
  it('names the measure and what became of it, with a number only where there is one', async () => {
    const { container, rerender } = render(ChangeRow, {
      name: 'Weight',
      id: 'w',
      said: { icon, text: 'Higher', out: true, testid: 'v' },
    });
    expect(screen.getByTestId('v')).toHaveTextContent('Higher');
    expect(screen.getByTestId('v')).toHaveClass('out');
    expect(container.querySelector('.meas')).toBeNull();
    await rerender({ value: '+2.0 dB' });
    expect(container.querySelector('.value')).toHaveTextContent('+2.0 dB');
  });
});

describe('NoiseBar', () => {
  it('places the band and the value, with a zero and its ends only when asked', async () => {
    const { container, rerender } = render(NoiseBar, {
      label: 'bar',
      band: [20, 60],
      at: 90,
    });
    expect(screen.getByRole('img', { name: 'bar' })).toBeInTheDocument();
    expect(container.querySelector<HTMLElement>('.band')!.style.width).toBe(
      '40%',
    );
    expect(container.querySelector('.zero')).toBeNull();
    await rerender({ zero: true, span: 3, inside: true });
    expect(container.querySelector('.axis')).toHaveTextContent('−30+3');
    expect(container.querySelector('.dot')).toHaveClass('in');
  });
});

describe('LikelyRange and VoiceStrip', () => {
  it('draws the stroke only for a value', () => {
    const { container } = render(LikelyRange, {
      lo: 20,
      hi: 80,
      ends: ['1', '2'],
      summary: 'range',
    });
    expect(screen.getByRole('img', { name: 'range' })).toHaveTextContent(
      /1\s*2/,
    );
    expect(container.querySelector('.you')).toBeNull();
  });
  it('marks a value that is not compared as hollow', async () => {
    const band = { n: 5, p10: 1, p25: 2, p50: 3, p75: 4, p90: 5 };
    const { rerender } = render(VoiceStrip, {
      dom: [0, 10],
      grid: [0, 10],
      densities: null,
      female: band,
      male: band,
      value: 5,
      ci: [4, 6],
      ticks: () => [5],
      tickText: (v: number) => v,
      summary: 'strip',
    });
    expect(screen.getByTestId('you-mark')).not.toHaveClass('hollow');
    await rerender({ hollow: true });
    expect(screen.getByTestId('you-hollow')).toHaveClass('hollow');
    expect(screen.getByTestId('you-range')).toHaveClass('hollow');
  });
});

describe("Live's looks", () => {
  const rect = { x: 1, y: 2, width: 8, height: 4 };
  it.each([
    ['trace', 0],
    ['trace-side', 0],
    ['lane', 2],
    ['lane-side', 0],
    ['strip', 0],
    ['strip-side', 0],
    ['usual', 0],
  ] as const)('a %s range is a rect with %i edges', (look, edges) => {
    const { container } = render(TargetBand, { look, ...rect });
    expect(container.querySelector('rect')).toHaveClass(look);
    expect(container.querySelectorAll('line')).toHaveLength(edges);
  });
  it('a preset range on a trace is edged only as the target, on a lane always', async () => {
    const { container, rerender } = render(TargetBand, {
      look: 'trace-preset',
      preset: 'andro',
      prefix: 'p',
      ...rect,
    });
    const r = () => container.querySelector('rect')!;
    expect(r()).toHaveAttribute('fill', 'url(#p-h)');
    expect(container.querySelectorAll('line')).toHaveLength(0);
    await rerender({ chosen: true });
    expect(r()).toHaveAttribute('fill', 'url(#p-k)');
    expect(container.querySelectorAll('line.andro')).toHaveLength(2);
    await rerender({ look: 'lane-preset', chosen: false });
    expect(r()).toHaveAttribute('fill', 'url(#p-h)');
    expect(container.querySelectorAll('line.andro')).toHaveLength(2);
  });
  it('a movable range on the strip says so, and a start is one line', () => {
    const open = render(TargetBand, { look: 'strip', open: true, ...rect });
    expect(open.container.querySelector('rect')).toHaveClass('strip', 'open');
    const across = render(TargetBand, { look: 'start', ...rect });
    const a = across.container.querySelector('line')!;
    expect([a.getAttribute('x2'), a.getAttribute('y2')]).toEqual(['9', '2']);
    const down = render(TargetBand, { look: 'strip-start', ...rect });
    const d = down.container.querySelector('line')!;
    expect([d.getAttribute('x2'), d.getAttribute('y2')]).toEqual(['1', '6']);
  });
  it('the hatches carry the prefix of their drawing', () => {
    const { container } = render(BandDefs, { prefix: 'q' });
    expect([...container.querySelectorAll('pattern')].map((p) => p.id)).toEqual(
      ['q-h', 'q-k', 'q-n'],
    );
  });
  it('a trace line keeps its data on the drawn path, under it a halo', () => {
    const { container } = render(Trace, {
      part: 'line',
      unsure: true,
      d: 'M0 0L1 1',
      'data-run': 'unsure',
    });
    const [halo, line] = container.querySelectorAll('path');
    expect(halo).toHaveClass('halo');
    expect(line).toHaveClass('line', 'unsure');
    expect(line).toHaveAttribute('data-run', 'unsure');
  });
  it('silence is fainter than noise', () => {
    const faint = render(Trace, { part: 'silence', prefix: 'a', x: 0, y: 0 });
    expect(faint.container.querySelector('rect')).toHaveAttribute(
      'fill-opacity',
      '0.5',
    );
    const noise = render(Trace, { part: 'silence', strong: true, x: 0, y: 0 });
    expect(noise.container.querySelector('rect')).toHaveAttribute(
      'fill-opacity',
      '1',
    );
  });
  it('a take is a named picture, one bar per peak', () => {
    const { container } = render(Peaks, { peaks: [0, 1], label: 'A take' });
    expect(screen.getByRole('img', { name: 'A take' })).toBeInTheDocument();
    expect(container.querySelectorAll('rect')).toHaveLength(2);
  });
  it('a swatch and a vowel are decoration or keep their data', () => {
    const band = render(Mark, { kind: 'band', preset: 'masc', block: true });
    expect(band.container.querySelector('span')).toHaveClass('masc', 'block');
    expect(band.container.querySelector('span')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    const off = render(Mark, {
      kind: 'dot-off',
      x: 10,
      y: 10,
      way: -1,
      'data-dot': 'off',
    });
    expect(off.container.querySelector('path')).toHaveAttribute(
      'd',
      'M5 3l5 7l5 -7',
    );
  });
  it('a knob thumb keeps the ring inside its target', () => {
    render(RangeSlider, {
      look: 'knob',
      thumbs: [{ id: 'a', value: 1, label: 'At', text: '1' }],
      min: 0,
      max: 2,
      y: 0,
      onchange: vi.fn(),
    });
    const t = screen.getByRole('slider', { name: 'At' });
    expect(t).toHaveClass('knob');
    expect(t.querySelector('span')).not.toBeNull();
  });
  it('a tool keeps its name, shows its words and has no tooltip', () => {
    render(IconButton, {
      icon,
      label: 'Hear it: a tone',
      words: 'Hear it',
      'aria-expanded': false,
    });
    const b = button('Hear it: a tone');
    expect(b).toHaveClass('iconbtn', 'round', 'tool');
    expect(b).toHaveTextContent('Hear it');
    expect(b).toHaveAttribute('aria-expanded', 'false');
    expect(b).not.toHaveAttribute('data-tooltip-trigger');
  });
  it('the chosen-value chip is a plain button with what leads it', () => {
    render(Chip, {
      tone: 'pick',
      lead: text('swatch'),
      children: text('Feminine'),
      'data-testid': 'pick',
    });
    const b = screen.getByTestId('pick');
    expect(b).toHaveClass('chip', 'pick');
    expect(b).toHaveTextContent(/swatch\s*Feminine/);
    expect(b).not.toHaveAttribute('aria-expanded');
    expect(b).not.toHaveAttribute('aria-pressed');
  });
  it('a stop button, a muted and a quiet badge, a floating and an inset card', () => {
    render(Button, { variant: 'stop', children: text('Halt') });
    expect(button('Halt')).toHaveClass('btn', 'stop');
    const muted = render(Badge, { kind: 'muted', children: text('Last') });
    expect(muted.container.querySelector('.badge')).toHaveClass('muted');
    const quiet = render(Badge, { quiet: true, children: text('vs you') });
    expect(quiet.container.querySelector('.badge')).toHaveClass('quiet');
    const card = render(Card, {
      float: true,
      inset: true,
      children: text('In'),
    });
    expect(card.container.querySelector('.card')).toHaveClass('float', 'inset');
  });
  it('a name that is no heading', () => {
    const { container } = render(CardHead, {
      icon,
      title: 'Pitch',
      level: 0,
      tall: 36,
    });
    expect(container.querySelector('b.title')).toHaveTextContent('Pitch');
    expect(screen.queryByRole('heading')).toBeNull();
    expect(container.querySelector('.card-head')).toHaveClass('tall36');
  });
  it('a running number, muted while it holds none', () => {
    const { container } = render(Metric, {
      size: 'live',
      value: '—',
      unit: 'Hz',
      quiet: true,
      testid: 'n',
    });
    expect(screen.getByTestId('n')).toHaveClass('val', 'quiet');
    expect(container.querySelector('.label')).toBeNull();
  });
  it('a share and a lean are named pictures', () => {
    render(LevelMeter, { share: 40, label: '40 percent' });
    expect(
      screen.getByRole('img', { name: '40 percent' }).querySelector('i'),
    ).toHaveStyle({ width: '40%' });
    render(LevelMeter, { pull: { dir: 1, mag: 2 }, label: 'Leans right' });
    const side = screen
      .getByRole('img', { name: 'Leans right' })
      .querySelector<HTMLElement>('.side')!;
    expect(side).toHaveClass('r');
    expect(side.style.width).toBe('30%');
  });
});

describe('Divided over its first', () => {
  it('says so', () => {
    const { container } = render(Divided, { first: true, children: text('A') });
    expect(container.firstElementChild).toHaveClass('divided', 'first');
  });
});

describe('Axis note with a slimmer edge', () => {
  it('says so on the words', () => {
    const { container } = render(Axis, { part: 'note', thin: true });
    expect(container.querySelector('text')).toHaveClass('note', 'thin');
  });
});

describe('Map parts', () => {
  it('a plot part is its own shape, and a link keeps its name and children', () => {
    const dots = render(PlotPart, {
      part: 'dots',
      color: 'var(--male)',
      dot: 6,
    });
    expect(dots.container.querySelector('path')).toHaveAttribute(
      'stroke-width',
      '6',
    );
    dots.unmount();
    const link = render(PlotPart, {
      part: 'link',
      href: '#/session/a',
      'aria-label': 'Open',
      children: text('x'),
    });
    expect(link.container.querySelector('a.link')!.namespaceURI).toBe(
      'http://www.w3.org/2000/svg',
    );
    expect(link.container.querySelector('a.link')).toHaveAttribute(
      'aria-label',
      'Open',
    );
  });
  it('a cover is one link named by its label', () => {
    render(Cover, {
      href: '#/map',
      label: 'Open the map',
      children: text('x'),
    });
    expect(screen.getByRole('link', { name: 'Open the map' })).toHaveAttribute(
      'href',
      '#/map',
    );
  });
  it('a data table is a table', () => {
    render(DataTable, { 'aria-label': 'Values', children: text('x') });
    expect(screen.getByRole('table', { name: 'Values' })).toHaveClass(
      'data-table',
    );
  });
  it('a side panel is a named complementary region, hidden as a sheet with nothing to say', () => {
    const open = render(SidePanel, {
      'aria-label': 'Selected',
      children: text('x'),
    });
    expect(
      screen.getByRole('complementary', { name: 'Selected' }),
    ).toBeVisible();
    open.unmount();
    const shut = render(SidePanel, { sheet: true, children: text('x') });
    expect(shut.container.querySelector('aside')).toHaveAttribute('hidden');
  });
});

describe('Badge that folds', () => {
  it('keeps its words apart so that a narrow container can leave them to the icon', () => {
    const { container } = render(Badge, {
      quiet: true,
      fold: true,
      children: text('vs you'),
    });
    expect(container.querySelector('.badge.fold .words')).toHaveTextContent(
      'vs you',
    );
  });
});

describe('Badge that wraps', () => {
  it('is marked to take a second line in a row that leaves it no room', () => {
    const { container } = render(Badge, {
      large: true,
      wrap: true,
      children: text('Needs 3 takes'),
    });
    expect(container.querySelector('.badge')).toHaveClass('large', 'wrap');
  });
});

describe('narrow and shared lines', () => {
  const icon = Star;
  const opt = (id: string) => ({ id, label: id, icon });
  it('only three or more choices with icons give them up where narrow', () => {
    for (const [ids, iconed] of [
      [['a', 'b', 'c'], true],
      [['a', 'b'], false],
    ] as const) {
      const { container, unmount } = render(Segmented, {
        label: 'S',
        options: ids.map(opt),
        value: 'a',
      });
      expect(
        container.querySelector('.wrap')!.classList.contains('iconed'),
      ).toBe(iconed);
      unmount();
    }
  });
  it('a disclosure whose line is shared keeps its arrow by the title', () => {
    for (const near of [true, false]) {
      const { container, unmount } = render(Collapsible, {
        title: 'T',
        look: 'text',
        near,
        children: createRawSnippet(() => ({ render: () => '<p>x</p>' })),
      });
      expect(
        container.querySelector('details')!.classList.contains('near'),
      ).toBe(near);
      unmount();
    }
  });
});
