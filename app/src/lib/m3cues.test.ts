// One recording through the app's path (dsp.wasm, analysis.ts) and through the batch pipeline that produced the map's and
// the model's values (crates/pipeline, `vocalotl-cues`): all seven measurements of data/measures.json, each read from the
// field that file names on both sides. The golden `tests/fixtures/parity/model_cues.json` is the pipeline's output
// (crates/pipeline/tests/app_cues.rs) on the Rainbow Passage part of the synthetic fixture, clean and with mains hum added.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  analyzeRecording,
  createEngines,
  type Cues,
  type Engines,
} from './analysis';
import { parseWav } from './audio';
import { DEFAULTS } from '@align/align.js';
import { cueVector, estimateM3, type M3Cue, type M3Model } from './m3';
import { CUE_IDS, MEASURES } from './measures';
import { semitones, stToHz } from './units';

const data = (f: string) => resolve(process.cwd(), 'public/data', f);
const golden = JSON.parse(
  readFileSync(
    resolve(process.cwd(), 'tests/fixtures/parity/model_cues.json'),
    'utf8',
  ),
) as Record<'clean' | 'hum', Record<string, number>>;
const model = JSON.parse(
  readFileSync(resolve(process.cwd(), '../bench/m3/m3_model.json'), 'utf8'),
) as M3Model;
let eng: Engines;
let fixture: Float32Array;

/** The passage part of fixture.wav, with the hum of crates/pipeline/tests/app_cues.rs when asked (16-bit rounding as there). */
function passage(hum: boolean): Float32Array {
  const a = 13 * 16000;
  const z = fixture.length - 2 * 16000;
  const out = new Float32Array(z - a);
  const tau = 2 * Math.PI;
  for (let i = 0; i < out.length; i++) {
    const t = i / 16000;
    const h = hum
      ? 32768 *
        (0.01 * Math.sin(tau * 50 * t) +
          0.005 * Math.sin(tau * 100 * t) +
          0.005 * Math.sin(tau * 150 * t))
      : 0;
    const x = Math.round(fixture[a + i] * 32768 + h);
    out[i] = Math.min(32767, Math.max(-32768, x)) / 32768;
  }
  return out;
}

beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => new Response(readFileSync(u)));
  eng = await createEngines({
    dsp: data('dsp.wasm'),
    alignWasm: data('align.wasm'),
    alignModel: data('align.bin'),
    graphs: { rainbow: data('rainbow.graph') },
  });
  const b = readFileSync(resolve(process.cwd(), 'tests/fixtures/fixture.wav'));
  fixture = parseWav(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer,
  )!.samples;
});

/** Margins, absolute, in the model's units (semitones, ln units), measured on this fixture, clean and hum.
 *
 *  With one alignment for both, the two paths are the same measurement: the largest difference seen is 3e-13 (floating
 *  rounding). That is `ROUNDING`, and it holds for all seven.
 *
 *  In use the app aligns with the robust graph a person's reading needs and the pipeline strictly, so a few vowel and
 *  speech frames differ. Measured app minus pipeline, clean / hum: f0_med -0.0075 / -0.0095 st, f0_p90 +0.020 / +0.004 st,
 *  f0_sd +0.007 / +0.009 st, ln_s -0.0003 / -0.0002; f2n, ln_speak and vdisp below 1e-12. `ALIGNED_APART` is about 2.5x
 *  the largest of these. */
const ROUNDING = 1e-9;
const ALIGNED_APART: Record<M3Cue, number> = {
  f0_med: 0.05,
  f0_p90: 0.05,
  f0_sd: 0.05,
  ln_s: 0.001,
  f2n: 1e-6,
  ln_speak: 1e-6,
  vdisp: 1e-6,
};
/** The pipeline's aligner settings (crates/align/src/decode.rs `Params::strict`), for the app's aligner. */
const STRICT = { skip: 1e9, rep: 1e9, back: 0, garb: 0, enter: 0, garbOn: 0 };

/** Both sides in the model's units, the fields taken from data/measures.json. */
const fromApp = (cues: Cues, id: M3Cue) => {
  const { app, model: unit } = MEASURES[id];
  const v = cues[app as keyof Cues] as number;
  return unit === 'st'
    ? semitones(v, stToHz(0))
    : unit === 'ln'
      ? Math.log(v)
      : v;
};
const fromTable = (row: Record<string, number>, id: M3Cue, field?: string) => {
  const { table, model: unit } = MEASURES[id];
  const v = row[field ?? table!];
  return unit === 'ln' ? Math.log(v) : v; // the tables' pitch fields are semitones already
};

function analyse(variant: 'clean' | 'hum', strict: boolean) {
  const own = { ...DEFAULTS };
  if (strict) Object.assign(DEFAULTS, STRICT);
  try {
    return analyzeRecording(eng, passage(variant === 'hum'), 16000);
  } finally {
    Object.assign(DEFAULTS, own);
  }
}

describe.each(['clean', 'hum'] as const)(
  'the app and the batch pipeline on one recording (%s)',
  (variant) => {
    it('agree on all seven to floating rounding when they align alike', () => {
      const g = golden[variant];
      const { cues } = analyse(variant, true);
      expect(CUE_IDS).toHaveLength(7);
      for (const id of CUE_IDS) {
        const diff = fromApp(cues, id) - fromTable(g, id);
        expect(Math.abs(diff), `${id} ${diff}`).toBeLessThanOrEqual(ROUNDING);
      }
    });

    it('would not agree had the table field been the ungated pitch', () => {
      const g = golden[variant];
      const { cues } = analyse(variant, true);
      for (const id of ['f0_med', 'f0_p90', 'f0_sd'] as const) {
        const ungated = MEASURES[id].table!.replace('f0g_', 'f0_');
        expect(ungated).not.toBe(MEASURES[id].table);
        const diff = fromApp(cues, id) - fromTable(g, id, ungated);
        expect(Math.abs(diff), `${id} ${diff}`).toBeGreaterThan(ROUNDING);
      }
    });

    it('stay within the stated margins with the aligner settings in use', () => {
      const g = golden[variant];
      const r = analyse(variant, false);
      const { values } = cueVector(r.cues, model);
      const diffs: Record<string, number> = {};
      for (const id of CUE_IDS) {
        const got = fromApp(r.cues, id);
        expect(Number.isFinite(got), `${id} is computed`).toBe(true);
        // what the model is given is this same value
        expect((values as Record<string, number>)[id], id).toBeCloseTo(got, 9);
        diffs[id] = got - fromTable(g, id);
        expect(Math.abs(diffs[id]), `${variant} ${id}`).toBeLessThanOrEqual(
          ALIGNED_APART[id],
        );
      }
      console.log('app minus pipeline', variant, JSON.stringify(diffs));
      // the stored voice-quality measures still match the pipeline (they are not model inputs)
      expect(Math.abs(r.cues.h1h2StarDb! - g.h1h2_star_db)).toBeLessThan(1e-6);
      expect(Math.abs(r.cues.cppsDb! - g.cpps_praat_vowels_db)).toBeLessThan(
        1e-6,
      );
      // and the whole chain: the app's cues go straight into the model
      const est = estimateM3(model, r.cues);
      expect(est.status).toBe('ok');
      if (est.status === 'ok') expect(est.missingCues).toEqual([]);
    });
  },
);
