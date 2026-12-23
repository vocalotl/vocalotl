// Live resonance from live vowel labels on the synthetic fixture (tests/fixtures/make_fixture.py): real WASM, real labeller model.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadAligner } from '@align/align.js';
import { analyzeRecording, createEngines, type Engines } from './analysis';
import { parseWav } from './audio';
import { loadDsp, type Dsp } from './dsp';
import { PitchStream } from './livepitch';
import type { Dot } from './livedots';
import { VowelFeed } from './vowelfeed';
import { isShown, LiveVowels, RATE, VOWELS, type LiveVowel } from './livevowel';

const data = (f: string) => resolve(process.cwd(), 'public/data', f);
const fixture = resolve(process.cwd(), 'tests/fixtures/fixture.wav');
/** Raw F0 (float32 little-endian, Hz, 0 = unvoiced) of every frame PitchStream releases on the fixture. The Rust port `app_f0`
 *  (crates/pipeline/src/bin/livevowel.rs) is tested against the same file. Rewrite after an intended tracker change:
 *  WRITE_APP_F0=1 npx vitest run src/lib/livevowel.test.ts */
const golden = resolve(process.cwd(), 'tests/fixtures/fixture_app_f0.f32');
/** The recorder worklet's block (public/recorder-worklet.js): one Web Audio render quantum. */
const QUANTUM = 128;
let eng: Engines;
let dsp: Dsp;
let rec: { samples: Float32Array; rate: number };

beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => new Response(readFileSync(u)));
  eng = await createEngines({
    dsp: data('dsp.wasm'),
    alignWasm: data('align.wasm'),
    alignModel: data('align.bin'),
    graphs: { rainbow: data('rainbow.graph') },
  });
  dsp = await loadDsp(readFileSync(data('dsp.wasm')));
  const b = readFileSync(fixture);
  rec = parseWav(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer,
  )!;
});

/** The fixture's raw F0 frames from the app's PitchStream (sliding-window pYIN), fed one worklet block at a time as the live worker
 *  (livepitch.worker.ts) receives them; `after(end, frames)` gets the frames finished by each block, `end` the samples heard so far. */
function stream(
  after: (end: number, frames: number[]) => void = () => {},
): Float32Array {
  const all: number[] = [];
  let pending: number[] = [];
  const pitch = new PitchStream(
    (p, r) => dsp.f0TrackVp(p, r),
    RATE,
    {},
    (f) => pending.push(f),
  );
  for (let i = 0; i < rec.samples.length; i += QUANTUM) {
    const block = rec.samples.subarray(i, i + QUANTUM);
    pitch.push(block);
    all.push(...pending);
    after(i + block.length, pending);
    pending = [];
  }
  return Float32Array.from(all);
}

/** The fixture in 100 ms blocks, each with the F0 frames finished by then. */
function blocks(push: (x: Float32Array, f0: Float32Array) => void): void {
  let f0: number[] = [];
  let start = 0;
  const flush = (end: number) => {
    push(rec.samples.slice(start, end), Float32Array.from(f0));
    f0 = [];
    start = end;
  };
  stream((end, frames) => {
    // a block that ends past the 100 ms boundary releases its frames after it
    if (end > start + 1600) flush(start + 1600);
    f0.push(...frames);
    if (end === start + 1600) flush(end);
  });
  if (start < rec.samples.length) flush(rec.samples.length);
}

/** The fixture through the worker's feed, in blocks of `size` samples at `rate`. */
async function fed(samples: Float32Array, rate: number, size: number) {
  const dots: Dot[] = [];
  let upto = 0;
  const feed = new VowelFeed(
    dsp,
    await loadAligner(data('align.wasm'), data('livevowel.bin')),
    (m) => {
      const r = m as { type: string; dots?: Dot[]; upto?: number };
      if (r.type !== 'vowels') return;
      dots.push(...r.dots!);
      upto = r.upto!;
    },
  );
  feed.handle({ type: 'init', rate, session: 1 });
  for (let i = 0; i < samples.length; i += size)
    feed.handle({
      type: 'block',
      audio: samples.slice(i, i + size),
      sent: 0,
      session: 1,
    });
  feed.handle({ type: 'reset', session: 1 });
  return { dots, upto };
}

describe('live vowel labels', () => {
  it('ships a causal labeller with 29 frames of look-ahead', async () => {
    const lab = await loadAligner(data('align.wasm'), data('livevowel.bin'));
    // lv_start returns -1 unless the model normalises causally, else its look-ahead in frames
    expect(lab.liveVowelStart()).toBe(29);
    lab.liveVowelStop();
  });

  it('shows every vowel of running speech, and a held one only when its halves agree and it is not "aw"', () => {
    const at = (
      hold: number | null,
      vowel: LiveVowel['vowel'],
      formants: number | null,
      harmonics: number,
    ) => isShown({ hold, vowel, formants, harmonics });
    expect(at(null, 'AO', null, 0)).toBe(true);
    expect(at(null, 'AA', 0.5, 0)).toBe(true);
    expect(at(1.2, 'AA', 0.1, 0)).toBe(true);
    expect(at(1.2, 'AA', 0.139, 0)).toBe(true); // ln 1.15 = 0.1398
    expect(at(1.2, 'AA', 0.141, 0)).toBe(false);
    expect(at(1.2, 'AA', -0.141, 0)).toBe(false);
    expect(at(1.2, 'AA', null, 0)).toBe(false);
    expect(at(0, 'AA', 0.5, 0)).toBe(false); // a hold from the first moment
    expect(at(1.2, 'AO', 0, 0)).toBe(false);
  });

  it('gives one value per vowel, in order, soon after it ended', async () => {
    const saved = analyzeRecording(eng, rec.samples, rec.rate).cues;
    const live = new LiveVowels(
      await loadAligner(data('align.wasm'), data('livevowel.bin')),
      dsp,
    );
    const got: (LiveVowel & { heard: number })[] = [];
    let heard = 0;
    blocks((x, f0) => {
      heard += x.length / RATE;
      got.push(...live.push(x, f0).map((v) => ({ ...v, heard })));
    });
    live.close();
    const lag = got.map((v) => v.heard - v.end).sort((a, b) => a - b);
    // 0.3 s of look-ahead, 0.1 s of search and blocks of 0.1 s; a vowel whose end is settled late takes longer
    expect(lag[lag.length >> 1]).toBeLessThan(0.5);
    expect(lag[lag.length - 1]).toBeLessThan(0.7);
    const seconds = rec.samples.length / RATE;
    expect(got.length / seconds).toBeGreaterThan(1.5);
    for (const [i, v] of got.entries()) {
      expect(VOWELS).toContain(v.vowel);
      expect(v.end - v.start).toBeGreaterThan(0.025);
      expect(v.end - v.start).toBeLessThan(0.3);
      if (i) expect(v.start).toBeGreaterThanOrEqual(got[i - 1].end - 1e-9);
      if (v.formants !== null)
        expect(v.value).toBeCloseTo((v.formants + v.harmonics) / 2, 9);
    }
    const mid = got.map((v) => v.value).sort((a, b) => a - b)[got.length >> 1];
    expect(Math.abs(mid - Math.log(saved.scale))).toBeLessThan(Math.log(1.076));
  });

  it('gives the worker the dots of the study path: the same audio, F0 frames and order', async () => {
    const live = new LiveVowels(
      await loadAligner(data('align.wasm'), data('livevowel.bin')),
      dsp,
    );
    const want: Dot[] = [];
    // the feed pushes whole blocks of 100 ms only
    let end = 0;
    blocks((x, f0) => {
      end += x.length;
      if (end % 1600) return;
      for (const v of live.push(x, f0))
        if (isShown(v)) want.push({ t: (v.start + v.end) / 2, v: v.value });
    });
    live.close();
    const got = await fed(rec.samples, RATE, QUANTUM);
    expect(got.dots).toEqual(want);
    expect(got.dots.length).toBeGreaterThan(50);
    expect(got.upto).toBe(rec.samples.length);
  });

  it('reads a 48 kHz microphone on the same scale and timeline', async () => {
    const x = new Float32Array(rec.samples.length * 3);
    for (let i = 0; i < x.length; i++) {
      const a = rec.samples[Math.floor(i / 3)];
      const b = rec.samples[Math.floor(i / 3) + 1] ?? a;
      x[i] = a + ((b - a) * (i % 3)) / 3;
    }
    const at16 = await fed(rec.samples, RATE, QUANTUM);
    const at48 = await fed(x, 3 * RATE, QUANTUM);
    const med = (d: Dot[]) => d.map((v) => v.v).sort()[d.length >> 1];
    expect(Math.abs(med(at48.dots) - med(at16.dots))).toBeLessThan(0.02);
    expect(Math.abs(at48.dots.length - at16.dots.length)).toBeLessThan(
      0.15 * at16.dots.length,
    );
    expect(Math.abs(at48.dots.at(-1)!.t - at16.dots.at(-1)!.t)).toBeLessThan(
      0.1,
    );
  });

  it('releases the same F0 frames on worklet blocks as the Rust port (app_f0)', () => {
    const f0 = stream();
    // every 10 ms frame up to the tracker's look-ahead, except the up to 3 that wait for a fourth (PitchStream tracks >= 4 new frames)
    const due = Math.floor((rec.samples.length / RATE - 0.045) / 0.01) + 1;
    expect(f0.length).toBeGreaterThan(due - 4);
    expect(f0.length).toBeLessThanOrEqual(due);
    if (process.env.WRITE_APP_F0) writeFileSync(golden, Buffer.from(f0.buffer));
    const b = readFileSync(golden);
    const want = new Float32Array(
      b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    );
    expect(f0.length).toBe(want.length);
    expect(Array.from(f0)).toEqual(Array.from(want));
  });

  it('measures nothing after close', async () => {
    const live = new LiveVowels(
      await loadAligner(data('align.wasm'), data('livevowel.bin')),
      dsp,
    );
    live.close();
    expect(
      dsp.vowelPush(
        new Float32Array(1600),
        new Float32Array(10),
        new Int32Array(0),
      ),
    ).toBeNull();
  });
});
