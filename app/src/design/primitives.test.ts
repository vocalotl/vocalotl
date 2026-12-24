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
import Badge from './Badge.svelte';
import Button from './Button.svelte';
import Card from './Card.svelte';
import CardHead from './CardHead.svelte';
import Chip from './Chip.svelte';
import Collapsible from './Collapsible.svelte';
import ConfirmDialog from './ConfirmDialog.svelte';
import DisclosureChip from './DisclosureChip.svelte';
import FocusHeader from './FocusHeader.svelte';
import GroupMark from './GroupMark.svelte';
import IconBadge from './IconBadge.svelte';
import IconButton from './IconButton.svelte';
import LevelMeter from './LevelMeter.svelte';
import MicPicker from './MicPicker.svelte';
import RoundButton from './RoundButton.svelte';
import Segmented from './Segmented.svelte';
import Sheet from './Sheet.svelte';
import Switch from './Switch.svelte';
import Toast from './Toast.svelte';
import ValuePill from './ValuePill.svelte';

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

describe('RoundButton', () => {
  it('is a link with href and a button without, with the same name', () => {
    const { unmount } = render(RoundButton, {
      icon,
      label: 'Next',
      href: '#/x',
    });
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute(
      'href',
      '#/x',
    );
    unmount();
    render(RoundButton, { icon, label: 'Next', plain: true });
    expect(button('Next')).toHaveClass('round', 'plain');
  });
  it('disabled is a disabled button, never a link that still works', () => {
    render(RoundButton, { icon, label: 'Next', href: '#/x', disabled: true });
    expect(screen.queryByRole('link')).toBeNull();
    expect(button('Next')).toBeDisabled();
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
    expect(container.querySelector('.mk.male')).not.toBeNull();
  });
  it('stays as it is while disabled', async () => {
    render(Chip, { disabled: true, children: text('VCTK') });
    button('VCTK').click();
    await tick();
    expect(button('VCTK')).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('DisclosureChip', () => {
  it('says what it opens and whether it is open', async () => {
    const onclick = vi.fn();
    const { rerender } = render(DisclosureChip, {
      open: false,
      controls: 'panel',
      tone: 'warn',
      onclick,
      children: text('5 of 8 fine'),
    });
    const c = button('5 of 8 fine');
    expect(c).toHaveAttribute('aria-controls', 'panel');
    expect(c).toHaveAttribute('aria-expanded', 'false');
    expect(c).toHaveClass('warn');
    await fireEvent.click(c);
    expect(onclick).toHaveBeenCalledOnce();
    await rerender({ open: true });
    expect(c).toHaveAttribute('aria-expanded', 'true');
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

describe('GroupMark, ValuePill, Badge and IconBadge', () => {
  it('a mark is decoration unless it is named', () => {
    const { container, unmount } = render(GroupMark, { group: 'female' });
    expect(container.querySelector('.mk')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    unmount();
    const named = render(GroupMark, { group: 'you', label: 'You' });
    expect(named.container.querySelector('.mk.you')).not.toHaveAttribute(
      'aria-hidden',
    );
    expect(screen.getByText('You')).toBeInTheDocument();
  });
  it('a value pill keeps its attributes', () => {
    render(ValuePill, {
      class: 'num',
      title: 'Nearest note',
      children: text('G3'),
    });
    expect(screen.getByTitle('Nearest note')).toHaveClass('pillval', 'num');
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
      expect(button('Stop recording, 0:07')).toBeInTheDocument();
      stop();
      location.hash = '#/';
    },
  );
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
