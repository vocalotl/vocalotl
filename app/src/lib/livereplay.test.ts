import { describe, expect, it } from 'vitest';
import { STORE_RATE } from './pcm';
import { REPLAY_S, ReplayBuffer, resample } from './livereplay';

const sine = (hz: number, seconds: number, rate: number) => Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));

describe('replay buffer', () => {
  it('keeps everything up to the cap, at 16 kHz', () => {
    const b = new ReplayBuffer(48000);
    b.push(sine(200, 5, 48000));
    expect(b.seconds).toBeCloseTo(5, 1);
    expect(b.take().length).toBeCloseTo(5 * STORE_RATE, -2);
  });
  it('keeps only the last 60 s of a longer session', () => {
    const b = new ReplayBuffer(16000);
    for (let i = 0; i < 9; i++) b.push(sine(200, 10, 16000)); // 90 s
    expect(REPLAY_S).toBe(60);
    expect(b.seconds).toBe(60);
    expect(b.take().length).toBe(60 * STORE_RATE);
  });
  it('the kept audio is the newest, oldest first', () => {
    const b = new ReplayBuffer(16000);
    b.push(new Float32Array(61 * 16000).fill(0.1));
    b.push(new Float32Array(1000).fill(-0.5));
    const t = b.take();
    expect(t.length).toBe(60 * STORE_RATE);
    expect(t[0]).toBeGreaterThan(0);
    expect(t[t.length - 1]).toBeLessThan(0);
    expect(t[t.length - 1000]).toBeLessThan(0);
    expect(t[t.length - 1001]).toBeGreaterThan(0);
  });
  it('is empty before any audio', () => {
    expect(new ReplayBuffer(48000).take().length).toBe(0);
  });
});

describe('resampling', () => {
  it('3:1 gives a third of the samples and keeps the tone', () => {
    const y = resample(sine(200, 1, 48000), 48000, 16000);
    expect(y.length).toBe(16000);
    const ref = sine(200, 1, 16000);
    for (const i of [100, 2000, 9000]) expect(y[i]).toBeCloseTo(ref[i], 1);
  });
  it('the same rate is returned as is', () => {
    const x = new Float32Array(10);
    expect(resample(x, 16000, 16000)).toBe(x);
  });
});
