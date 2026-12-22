import { describe, expect, it } from 'vitest';
import { STORE_RATE } from './pcm';
import { REPLAY_S, ReplayBuffer } from './livereplay';

const sine = (hz: number, seconds: number, rate: number) =>
  Float32Array.from(
    { length: Math.round(seconds * rate) },
    (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate),
  );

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
    expect(t[t.length - 960]).toBeLessThan(0);
    expect(t[t.length - 1040]).toBeGreaterThan(0);
  });
  it('is empty before any audio', () => {
    expect(new ReplayBuffer(48000).take().length).toBe(0);
  });
});

const pitch = (x: Int16Array, rate: number) => {
  let crossings = 0;
  let first = -1;
  let last = -1;
  for (let i = 1; i < x.length; i++)
    if (x[i - 1] < 0 && x[i] >= 0) {
      const f = i - 1 + -x[i - 1] / (x[i] - x[i - 1]);
      if (first < 0) first = f;
      last = f;
      crossings++;
    }
  return ((crossings - 1) * rate) / (last - first);
};
const cents = (a: number, b: number) => 1200 * Math.log2(a / b);

describe('replay in blocks of 128 samples, as the microphone delivers them', () => {
  for (const rate of [48000, 44100, 32000]) {
    it(`a 200 Hz tone at ${rate} Hz keeps its length and pitch`, () => {
      const b = new ReplayBuffer(rate);
      const all = sine(200, 4, rate);
      for (let i = 0; i + 128 <= all.length; i += 128)
        b.push(all.slice(i, i + 128));
      const t = b.take();
      expect(Math.abs(t.length / STORE_RATE - 4)).toBeLessThan(0.02);
      expect(
        Math.abs(cents(pitch(t.slice(200), STORE_RATE), 200)),
      ).toBeLessThan(2);
    });
  }
  it('a tone above the new Nyquist does not fold into the replay', () => {
    const b = new ReplayBuffer(48000);
    const all = sine(11000, 1, 48000);
    for (let i = 0; i + 128 <= all.length; i += 128)
      b.push(all.slice(i, i + 128));
    const t = b.take();
    const peak = t.slice(200).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(peak / 32768).toBeLessThan(0.05);
  });
  it('blocks of any size give the same audio as one long push', () => {
    const all = sine(300, 1, 44100);
    const one = new ReplayBuffer(44100);
    one.push(all);
    const many = new ReplayBuffer(44100);
    for (let i = 0; i < all.length; i += 100) many.push(all.slice(i, i + 100));
    const a = one.take();
    const c = many.take();
    expect(c.length).toBe(a.length);
    for (let i = 0; i < a.length; i++)
      expect(Math.abs(a[i] - c[i])).toBeLessThanOrEqual(1);
  });
});
