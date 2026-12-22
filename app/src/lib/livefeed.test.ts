import { describe, expect, it, vi } from 'vitest';
import type { Dsp } from './dsp';
import { LiveFeed } from './livefeed';
import { BreathFeed } from './breathfeed';

const dsp = () =>
  ({
    breathOpen: vi.fn(),
    breathClose: vi.fn(),
    breathAudio: vi.fn(),
    breathPush: vi.fn(() => ({ value: null, noise: null, speech_s: 0 })),
    f0TrackVp: vi.fn((x: Float32Array, rate: number) => {
      const n = Math.floor(x.length / rate / 0.01);
      return { f0: new Float32Array(n), vp: new Float32Array(n) };
    }),
  }) as unknown as Dsp;
const block = () => ({ type: 'block' as const, audio: new Float32Array(128), sent: 0 });

describe('the live pitch worker', () => {
  it('never does breathiness work, so a breathiness reading cannot delay the pitch display', () => {
    const d = dsp();
    const f = new LiveFeed(d, () => {});
    f.handle({ type: 'init', rate: 48000 });
    for (let i = 0; i < 2000; i++) f.handle(block());
    f.handle({ type: 'reset' });
    expect(d.f0TrackVp).toHaveBeenCalled();
    for (const k of ['breathOpen', 'breathAudio', 'breathPush', 'breathClose'] as const) expect(d[k]).not.toHaveBeenCalled();
  });
});

describe('the live breathiness worker', () => {
  it('passes every block on as it comes and reads about every 200 ms', () => {
    let t = 0;
    const d = dsp();
    const out: object[] = [];
    const f = new BreathFeed(d, (m) => out.push(m), () => t);
    f.handle({ type: 'init', rate: 48000 });
    f.handle(block());
    expect(d.breathAudio).toHaveBeenCalledTimes(1);
    expect(d.breathPush).not.toHaveBeenCalled();
    t = 200;
    f.handle(block());
    expect(d.breathAudio).toHaveBeenCalledTimes(2);
    expect(d.breathPush).toHaveBeenCalledTimes(1);
    // the reading carries no samples: they all went in by breathAudio
    expect((d.breathPush as unknown as { mock: { calls: Float32Array[][] } }).mock.calls[0][0]).toHaveLength(0);
    expect(out).toEqual([{ type: 'ready' }, { type: 'breath', reading: { value: null, noise: null, speech_s: 0 } }]);
  });

  it('drops blocks that arrive after a reset, and closes its session once', () => {
    const d = dsp();
    const f = new BreathFeed(d, () => {}, () => 0);
    f.handle({ type: 'init', rate: 48000 });
    f.handle(block());
    f.handle({ type: 'reset' });
    for (let i = 0; i < 1000; i++) f.handle(block());
    f.handle({ type: 'reset' });
    expect(d.breathAudio).toHaveBeenCalledTimes(1);
    expect(d.breathClose).toHaveBeenCalledTimes(1);
  });
});
