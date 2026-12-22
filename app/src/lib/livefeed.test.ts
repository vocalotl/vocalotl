import { describe, expect, it, vi } from 'vitest';
import type { Dsp } from './dsp';
import { LiveFeed } from './livefeed';

const dsp = () =>
  ({
    breathOpen: vi.fn(),
    breathClose: vi.fn(),
    breathPush: vi.fn(() => ({ value: null, noise: null, speech_s: 0 })),
    f0TrackVp: (x: Float32Array, rate: number) => {
      const n = Math.floor(x.length / rate / 0.01);
      return { f0: new Float32Array(n), vp: new Float32Array(n) };
    },
  }) as unknown as Dsp;
const block = () => ({ type: 'block' as const, audio: new Float32Array(128), sent: 0 });

describe('the live worker’s audio buffer', () => {
  it('is drained at each breathiness reading', () => {
    let t = 0;
    const d = dsp();
    const f = new LiveFeed(d, () => {}, () => t);
    f.handle({ type: 'init', rate: 48000 });
    f.handle(block());
    expect(f.pendingSamples).toBe(128);
    t = 200;
    f.handle(block());
    expect(f.pendingSamples).toBe(0);
    expect(d.breathPush).toHaveBeenCalledTimes(1);
  });

  it('holds nothing after a reset, and blocks that arrive then are dropped', () => {
    const f = new LiveFeed(dsp(), () => {}, () => 0);
    f.handle({ type: 'init', rate: 48000 });
    f.handle(block());
    f.handle({ type: 'reset' });
    for (let i = 0; i < 1000; i++) f.handle(block());
    expect(f.pendingSamples).toBe(0);
  });
});
