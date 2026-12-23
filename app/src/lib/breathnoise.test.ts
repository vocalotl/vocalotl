// "Too noisy" through the breathiness worker's feed and the built dsp.wasm, on a synthetic voice in a room that gets louder.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { BreathFeed } from './breathfeed';
import { loadDsp, type BreathReading, type Dsp } from './dsp';

const RATE = 48000;
const wasm = readFileSync(resolve(process.cwd(), 'public/data/dsp.wasm'));
let d: Dsp;
beforeAll(async () => {
  d = await loadDsp(
    wasm.buffer.slice(
      wasm.byteOffset,
      wasm.byteOffset + wasm.byteLength,
    ) as ArrayBuffer,
  );
});

/** Phrases of 1.4 s with pauses of 0.7 s; the room is about 37 dB under the voice, 17 dB from `loudFrom` to `loudTo` (s). */
function voice(seconds: number, loudFrom: number, loudTo = seconds) {
  const x = new Float32Array(seconds * RATE);
  let seed = 7;
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    ph += (2 * Math.PI * (165 + 35 * Math.sin(t))) / RATE;
    x[i] = (seed / 2 ** 31 - 1) * (t >= loudFrom && t < loudTo ? 0.03 : 0.003);
    if (t % 2.1 > 0.7)
      for (let k = 1; k <= 10; k++) x[i] += (Math.sin(k * ph) / k) * 0.08;
  }
  return x;
}

/** The readings of one Live session, at the time (s) of each; the worker's clock runs with the audio. */
function session(
  feed: BreathFeed,
  id: number,
  x: Float32Array,
  clock: { ms: number },
  out: object[],
) {
  out.length = 0;
  const t0 = clock.ms;
  feed.handle({ type: 'init', rate: RATE, session: id });
  for (let i = 0; i + 128 <= x.length; i += 128) {
    clock.ms = t0 + ((i + 128) / RATE) * 1000;
    feed.handle({
      type: 'block',
      audio: x.slice(i, i + 128),
      sent: 0,
      session: id,
    });
  }
  feed.handle({ type: 'reset', session: id });
  return (
    out as { type: string; upto: number; reading: BreathReading }[]
  ).flatMap((m) =>
    m.type === 'breath' ? [{ t: m.upto / RATE, r: m.reading }] : [],
  );
}

describe('"Too noisy" in the breathiness worker', () => {
  it('shows within 20 s of a lasting rise, goes after the fall, and a restart remembers nothing', () => {
    const clock = { ms: 0 };
    const out: object[] = [];
    const feed = new BreathFeed(
      d,
      (m) => out.push(m),
      () => clock.ms,
    );
    const first = session(feed, 1, voice(90, 40, 65), clock, out);
    const at = (from: number, noisy: boolean) => {
      const x = first.find((x) => x.t > from && x.r.too_noisy === noisy);
      expect(x, `too_noisy never ${noisy} after ${from} s`).toBeDefined();
      return x!.t - from;
    };
    expect(first.some((x) => x.t < 40 && x.r.too_noisy)).toBe(false);
    // the page shows a state once it has held for 1 s
    expect(at(40, true)).toBeLessThan(19);
    expect(at(65, false)).toBeLessThan(19);
    expect(
      first.some(
        (x) => x.t < 40 && x.r.value !== null && x.r.too_noisy === false,
      ),
    ).toBe(true);

    const again = session(feed, 2, voice(20, 99), clock, out);
    const fresh = session(
      new BreathFeed(
        d,
        (m) => out.push(m),
        () => clock.ms,
      ),
      3,
      voice(20, 99),
      clock,
      out,
    );
    expect(again.length).toBeGreaterThan(95);
    expect(again).toEqual(fresh);
  }, 60_000);
});
