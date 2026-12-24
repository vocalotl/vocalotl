// The app's own take pipeline and Heard as on every version of every take (docs/research/prereg-band-heard.md): analyzeTake
// (app/src/lib/analysis.ts), cueVector, scoreVector and typicalLlr (m3.ts), takeSpan (heard.ts) with the shipped model file.
//
//   node bench/bandheard/measure.mjs MANIFEST.jsonl OUT.jsonl
//
// MANIFEST: versions.py. OUT holds per-take values: for Common Voice it never leaves the private job and release.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [manifest, outPath] = process.argv.slice(2).map((p) => resolve(p));
const app = resolve(here, '../../app');
process.chdir(app);
const { createServer } = await import(
  resolve(app, 'node_modules/vite/dist/node/index.js')
);
const server = await createServer({
  root: app,
  cacheDir: resolve(tmpdir(), `vite-${process.pid}`),
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
});
const load = (p) => server.ssrLoadModule(p);
const A = await load('/src/lib/analysis.ts');
const M = await load('/src/lib/m3.ts');
const H = await load('/src/lib/heard.ts');
const { parseWav } = await load('/src/lib/audio.ts');
const { PASSAGES } = await load('/src/lib/passages.ts');
const data = (f) => resolve(app, 'public/data', f);
globalThis.fetch = async (u) => new Response(readFileSync(u));
const eng = await A.createEngines({
  dsp: data('dsp.wasm'),
  alignWasm: data('align.wasm'),
  alignModel: data('align.bin'),
  graphs: Object.fromEntries(PASSAGES.map((p) => [p.id, data(p.graph)])),
});
const model = JSON.parse(readFileSync(data('m3_model.json'), 'utf8'));

/// What each arm leaves out. "pitch only" keeps the three pitch measurements.
const ARMS = {
  all: [],
  'no s': ['ln_speak'],
  'no s, resonance': ['ln_speak', 'ln_s'],
  'no s, resonance, brightness': ['ln_speak', 'ln_s', 'f2n'],
  'pitch only': ['ln_speak', 'ln_s', 'f2n', 'vdisp'],
};
const PITCH = ['f0_med', 'f0_p90', 'f0_sd'];
const without = (values, drop) =>
  Object.fromEntries(
    Object.entries(values).map(([k, v]) => [k, drop.includes(k) ? NaN : v]),
  );
const num = (x) => (Number.isFinite(x) ? x : null);

function heard(values, v, drop) {
  const x = without(values, drop);
  const seen = Object.values(x).filter(Number.isFinite).length;
  if (seen < model.min_core_cues) return { none: 'few' };
  const vLnS = drop.includes('ln_s') ? 0 : v;
  const r = M.scoreVector(model, x, vLnS);
  if (r.lessCertain) return { none: 'less' };
  const { at, lo, hi } = H.takeHeard(model, x, vLnS);
  return { at, lo, hi };
}

function run(t) {
  const b = readFileSync(t.wav);
  const rec = parseWav(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
  );
  const pid = `take:${t.id}`;
  eng.graphs[pid] = A.parseGraph(readFileSync(t.graph, 'utf8'));
  try {
    const k = A.analyzeTake(eng, rec.samples, rec.rate, pid, {});
    const f = (
      k.result?.checks ?? eng.dsp.check(rec.samples, rec.rate)
    ).findings.find((q) => q.id === 'bandlimit');
    const band = { status: f?.status ?? 'none', edge: f?.value ?? null };
    if (k.fatal) return { fatal: k.fatal.reason, band };
    const { values, vLnS } = M.cueVector(k.result.cues, model);
    const place = (drop) =>
      num(
        H.takeHeard(
          model,
          without(values, drop),
          drop.includes('ln_s') ? 0 : vLnS,
        ).at,
      );
    return {
      fatal: null,
      band,
      excluded: k.result.quality.excluded,
      snr: k.result.passage.snrDb,
      vowels: k.result.passage.vowelTokens,
      values: Object.fromEntries(
        Object.entries(values).map(([a, v]) => [a, num(v)]),
      ),
      vLnS,
      // where the pitch and the vowel measurements put the voice on their own
      atPitch: place(ARMS['pitch only']),
      atVowels: place(PITCH),
      arms: Object.fromEntries(
        Object.entries(ARMS).map(([a, drop]) => [a, heard(values, vLnS, drop)]),
      ),
    };
  } finally {
    delete eng.graphs[pid];
  }
}

const lines = readFileSync(manifest, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
let errors = 0;
const out = lines.map((t) => {
  let r;
  try {
    r = run(t);
  } catch {
    errors++;
    r = { fatal: 'error', band: { status: 'none', edge: null } };
  }
  rmSync(t.wav);
  return JSON.stringify({
    corpus: t.group,
    speaker: t.speaker,
    length: t.id.split('_').at(-1),
    variant: t.variant,
    ...r,
  });
});
writeFileSync(outPath, out.map((l) => l + '\n').join(''));
console.log(`${lines.length} versions, ${errors} errors`);
await server.close();
