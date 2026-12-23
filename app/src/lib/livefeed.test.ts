import { describe, expect, it, vi } from 'vitest';
import type { Dsp } from './dsp';
import { LiveFeed } from './livefeed';
import { BreathFeed } from './breathfeed';

const dsp = () =>
  ({
    breathOpen: vi.fn(),
    breathClose: vi.fn(),
    breathAudio: vi.fn(),
    breathPush: vi.fn(() => ({ value: null, too_noisy: null, speech_s: 0 })),
    f0TrackVp: vi.fn((x: Float32Array, rate: number) => {
      const n = Math.floor(x.length / rate / 0.01);
      return { f0: new Float32Array(n), vp: new Float32Array(n) };
    }),
  }) as unknown as Dsp;
const block = (session = 1) => ({
  type: 'block' as const,
  audio: new Float32Array(128),
  sent: 0,
  session,
});
const init = (session = 1) => ({ type: 'init' as const, rate: 48000, session });
const reset = (session = 1) => ({ type: 'reset' as const, session });

describe('the live pitch worker', () => {
  it('never does breathiness work, so a breathiness reading cannot delay the pitch display', () => {
    const d = dsp();
    const f = new LiveFeed(d, () => {});
    f.handle(init());
    for (let i = 0; i < 2000; i++) f.handle(block());
    f.handle(reset());
    expect(d.f0TrackVp).toHaveBeenCalled();
    for (const k of [
      'breathOpen',
      'breathAudio',
      'breathPush',
      'breathClose',
    ] as const)
      expect(d[k]).not.toHaveBeenCalled();
  });
});

describe('the live breathiness worker', () => {
  it('passes every block on as it comes and reads about every 200 ms', () => {
    let t = 0;
    const d = dsp();
    const out: object[] = [];
    const f = new BreathFeed(
      d,
      (m) => out.push(m),
      () => t,
    );
    f.handle(init());
    f.handle(block());
    expect(d.breathAudio).toHaveBeenCalledTimes(1);
    expect(d.breathPush).not.toHaveBeenCalled();
    t = 200;
    f.handle(block());
    expect(d.breathAudio).toHaveBeenCalledTimes(2);
    expect(d.breathPush).toHaveBeenCalledTimes(1);
    // the reading carries no samples: they all went in by breathAudio
    expect(
      (d.breathPush as unknown as { mock: { calls: Float32Array[][] } }).mock
        .calls[0][0],
    ).toHaveLength(0);
    expect(out).toEqual([
      { type: 'ready', session: 1 },
      {
        type: 'breath',
        reading: { value: null, too_noisy: null, speech_s: 0 },
        session: 1,
        upto: 256,
      },
    ]);
  });

  it('drops blocks that arrive after a reset, and closes its session once', () => {
    const d = dsp();
    const f = new BreathFeed(
      d,
      () => {},
      () => 0,
    );
    f.handle(init());
    f.handle(block());
    f.handle(reset());
    for (let i = 0; i < 1000; i++) f.handle(block());
    f.handle(reset());
    expect(d.breathAudio).toHaveBeenCalledTimes(1);
    expect(d.breathClose).toHaveBeenCalledTimes(1);
  });
});

describe('a worker and the sessions of its page', () => {
  it('pitch: replies carry the session, and blocks and resets of another are dropped', () => {
    const d = dsp();
    const out: { type: string; session?: number }[] = [];
    const f = new LiveFeed(d, (m) => out.push(m as { type: string }));
    f.handle(init(2));
    for (let i = 0; i < 2000; i++) f.handle(block(1));
    expect(d.f0TrackVp).not.toHaveBeenCalled();
    f.handle(reset(1));
    for (let i = 0; i < 2000; i++) f.handle(block(2));
    expect(out.length).toBeGreaterThan(1);
    expect(out.every((m) => m.session === 2)).toBe(true);
  });

  it('breathiness: replies carry the session and the samples taken in; another session changes nothing', () => {
    let t = 0;
    const d = dsp();
    const out: { type: string; session?: number; upto?: number }[] = [];
    const f = new BreathFeed(
      d,
      (m) => out.push(m as { type: string }),
      () => t,
    );
    f.handle(init(2));
    f.handle(block(1));
    f.handle(reset(1));
    t = 200;
    f.handle(block(2));
    expect(d.breathAudio).toHaveBeenCalledTimes(1);
    expect(d.breathClose).not.toHaveBeenCalled();
    expect(out.at(-1)).toMatchObject({ type: 'breath', session: 2, upto: 128 });
    f.handle(init(3));
    t = 400;
    f.handle(block(3));
    expect(out.at(-1)).toMatchObject({ session: 3, upto: 128 });
  });
});
