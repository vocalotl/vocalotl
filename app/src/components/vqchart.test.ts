import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/svelte';
import VoiceQualityProgress from './VoiceQualityProgress.svelte';
import { REASON_TEXT } from '../lib/quality';

afterEach(cleanup);

const reading = (value: number) => ({
  value,
  unit: 'dB',
  usable: 500,
  tier: 'measured',
  suppressed: null,
});
// three takes for a baseline, then two neighbours left out for different reasons
const sessions = [null, null, null, 'noise', 'processing'].map((why, i) => ({
  id: `s${i}`,
  createdAt: new Date(Date.UTC(2026, 9, 1 + i)).toISOString(),
  source: 'microphone',
  device: { userAgent: 'ua', label: 'mic A', sampleRate: 16000 },
  result: {
    voice: {
      weight: { h1h2Star: reading(5) },
      cpps: { vowels: reading(12) },
      conditions: { f0MedianHz: 190 },
    },
    quality: { excluded: why ? { breath: why } : {}, notes: [] },
  },
}));

describe('rejected sessions on the breathiness chart', () => {
  const card = () =>
    render(VoiceQualityProgress, {
      oldest: sessions as never,
    }).getByTestId('vq-chart-breath');

  it('one reason is written: the latest', () => {
    const labels = card().querySelectorAll('[data-testid="vq-hollow-label"]');
    expect([...labels].map((e) => e.textContent)).toEqual([
      REASON_TEXT.processing,
    ]);
  });

  it('every reason is in the accessible text', () => {
    const said = card()
      .querySelector('svg[role="img"]')!
      .getAttribute('aria-label')!;
    for (const why of [REASON_TEXT.noise, REASON_TEXT.processing])
      expect(said.split(`Not compared: ${why}`), why).toHaveLength(2);
  });
});
