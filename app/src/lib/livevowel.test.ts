// Live resonance from live vowel labels on the synthetic fixture (tests/fixtures/make_fixture.py): real WASM, real labeller model.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadAligner } from '@align/align.js';
import { analyzeRecording, createEngines, type Engines } from './analysis';
import { parseWav } from './audio';
import { loadDsp, type Dsp, type ResoReading } from './dsp';
import { PitchStream } from './livepitch';
import {
  GROUPS,
  isShown,
  LiveResonance,
  LiveVowels,
  labelsOf,
  RATE,
  VOWELS,
  type LiveVowel,
} from './livevowel';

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

/** The fixture through a live resonance session: PitchStream on worklet blocks, and LiveResonance every 100 ms with the F0 frames
 *  finished by then (as the research's `APP` row, `app_run`). */
async function session(): Promise<ResoReading[]> {
  const lab = await loadAligner(data('align.wasm'), data('livevowel.bin'));
  const live = new LiveResonance(lab, dsp);
  const out: ResoReading[] = [];
  blocks((x, f0) => out.push(live.push(x, f0)!));
  live.close();
  return out;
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

describe('live vowel labels', () => {
  it('labels a frame only when one vowel reaches the threshold', () => {
    const g = new Float32Array(3 * GROUPS);
    g[7] = 0.9; // frame 0: IY
    g[GROUPS + 2] = 0.4; // frame 1: AH below 0.5
    g[GROUPS + 10] = 0.6;
    g[2 * GROUPS + 10] = 1; // frame 2: other
    expect(Array.from(labelsOf(g))).toEqual([7, -1, -1]);
  });

  it('labels the arg-max vowel, not the first one over the threshold', () => {
    const g = new Float32Array(2 * GROUPS);
    g[2] = 0.3; // frame 0: AH reaches 0.3, IY is larger
    g[7] = 0.6;
    g[GROUPS + 2] = 0.35; // frame 1: other (0.4) is larger than any vowel
    g[GROUPS + 10] = 0.4;
    expect(Array.from(labelsOf(g, 0.3))).toEqual([7, -1]);
  });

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

  it('reads the fixture on the check-in scale within the change threshold', async () => {
    expect(rec.rate).toBe(RATE);
    const saved = analyzeRecording(eng, rec.samples, rec.rate).cues.scale;
    const live = await session();
    const values = live
      .map((r) => r.scale)
      .filter((v): v is number => v !== null);
    expect(values.length).toBeGreaterThan(50);
    const lnMean = values.reduce((a, v) => a + Math.log(v), 0) / values.length;
    expect(Math.abs(lnMean - Math.log(saved))).toBeLessThan(Math.log(1.076));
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

  it('gives no reading before any vowel and stops after close', async () => {
    const lab = await loadAligner(data('align.wasm'), data('livevowel.bin'));
    const live = new LiveResonance(lab, dsp);
    const silence = new Float32Array(1600);
    expect(live.push(silence, new Float32Array(10))).toEqual({
      scale: null,
      chunks: 0,
    });
    live.close();
    expect(
      dsp.vowelPush(silence, new Float32Array(10), new Int32Array(0)),
    ).toBeNull();
    expect(
      dsp.resoPush(silence, new Float32Array(10), new Int32Array(10)),
    ).toBeNull();
  });
});
