import { describe, expect, it } from 'vitest';
import { shortMicLabel } from './micpref';

describe('shortMicLabel', () => {
  it.each([
    ['Default - MacBook Pro Microphone (Built-in)', 'MacBook Pro Microphone'],
    ['Microphone (Realtek(R) Audio)', 'Realtek Audio'],
    ['Communications - Headset (046d:0825)', 'Headset'],
    ['Blue Yeti', 'Blue Yeti'],
  ])('%s', (label, short) => expect(shortMicLabel(label)).toBe(short));
  it('never returns an empty name', () => {
    expect(shortMicLabel('Default - ')).not.toBe('');
  });
  it('is never longer than the limit', () => {
    expect(
      shortMicLabel(
        'A very long name of an audio input device that goes on',
        20,
      ).length,
    ).toBeLessThanOrEqual(20);
  });
});
