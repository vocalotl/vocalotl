import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import Settings from './Settings.svelte';
import { perception, setPerception } from '../lib/perceptionStore.svelte';

const show = () =>
  render(Settings, {
    theme: 'light',
    onTheme: () => {},
    onMessage: () => {},
    version: 'test',
  });
const group = () =>
  within(screen.getByRole('group', { name: 'Show how a recording may sound' }));
const pressed = () =>
  group()
    .getAllByRole('button')
    .map((b) => `${b.textContent!.trim()}:${b.getAttribute('aria-pressed')}`);
const note = () => screen.getByTestId('perception-note');

afterEach(() => setPerception('ask'));

describe('Settings: Everywhere, Map only, Hidden', () => {
  it('reads "Map only" on a first visit, which is what the app does then', () => {
    show();
    expect(pressed()).toEqual([
      'Everywhere:false',
      'Map only:true',
      'Hidden:false',
    ]);
    expect(note()).toHaveTextContent('Voices on the map, not your results');
    expect(note()).toHaveAttribute('role', 'status');
    expect(perception.setting).toBe('ask');
  });
  it('sets each of the three, with its line under the title', async () => {
    show();
    for (const [name, setting, line] of [
      ['Everywhere', 'on', 'Your results and voices on the map'],
      ['Hidden', 'off', 'Not shown'],
      ['Map only', 'map', 'Voices on the map, not your results'],
    ]) {
      await fireEvent.click(group().getByRole('button', { name }));
      expect(perception.setting).toBe(setting);
      expect(localStorage.getItem('vocalotl-perception')).toBe(setting);
      expect(
        group().getByRole('button', { name }).getAttribute('aria-pressed'),
      ).toBe('true');
      expect(note()).toHaveTextContent(line);
    }
  });
});
