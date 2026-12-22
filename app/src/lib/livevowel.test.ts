// Live resonance from live vowel labels on the synthetic fixture (tests/fixtures/make_fixture.py): real WASM, real labeller model.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadAligner } from '@align/align.js';
import { analyzeRecording, createEngines, type Engines } from './analysis';
import { parseWav } from './audio';
import { loadDsp, type Dsp, type ResoReading } from './dsp';
import { GROUPS, LiveResonance, labelsOf, RATE } from './livevowel';

const data = (f: string) => resolve(process.cwd(), 'public/data', f);
const fixture = resolve(process.cwd(), 'tests/fixtures/fixture.wav');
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
  rec = parseWav(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)!;
});

/** The fixture through a live session in 100 ms blocks, F0 frames released 45 ms behind the audio (as the pitch tracker does). */
async function session(): Promise<ResoReading[]> {
  const lab = await loadAligner(data('align.wasm'), data('livevowel.bin'));
  const f0 = dsp.f0Track(rec.samples, RATE);
  const live = new LiveResonance(lab, dsp);
  const out: ResoReading[] = [];
  let sent = 0;
  for (let i = 0; i < rec.samples.length; i += 1600) {
    const end = Math.min(i + 1600, rec.samples.length);
    const ready = Math.min(f0.length, Math.floor((end / RATE - 0.045) / 0.01) + 1);
    out.push(live.push(rec.samples.subarray(i, end), f0.subarray(sent, ready))!);
    sent = Math.max(sent, ready);
  }
  live.close();
  return out;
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

  it('reads the fixture on the check-in scale within the change threshold', async () => {
    expect(rec.rate).toBe(RATE);
    const saved = analyzeRecording(eng, rec.samples, rec.rate).cues.scale;
    const live = await session();
    const values = live.map((r) => r.scale).filter((v): v is number => v !== null);
    expect(values.length).toBeGreaterThan(50);
    const lnMean = values.reduce((a, v) => a + Math.log(v), 0) / values.length;
    expect(Math.abs(lnMean - Math.log(saved))).toBeLessThan(Math.log(1.076));
  });

  it('gives no reading before any vowel and stops after close', async () => {
    const lab = await loadAligner(data('align.wasm'), data('livevowel.bin'));
    const live = new LiveResonance(lab, dsp);
    const silence = new Float32Array(1600);
    expect(live.push(silence, new Float32Array(10))).toEqual({ scale: null, chunks: 0 });
    live.close();
    expect(dsp.resoPush(silence, new Float32Array(10), new Int32Array(10))).toBeNull();
  });
});
