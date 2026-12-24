// What compare.mjs and alignstudy.mjs share: the app's code loaded by vite, the takes as 16 kHz files, and the batch
// pipeline's result for each. Takes its paths from the command line: WORK VOCALOTL_CUES CMUDICT.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = dirname(fileURLToPath(import.meta.url));
export const [work, cues, cmudict] = process.argv
  .slice(2)
  .map((p) => resolve(p));
export const app = resolve(here, '../../app');
process.chdir(app);
const { createServer } = await import(
  resolve(app, 'node_modules/vite/dist/node/index.js')
);
export const server = await createServer({
  root: app,
  cacheDir: resolve(tmpdir(), `vite-${process.pid}`),
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
});
export const load = (p) => server.ssrLoadModule(p);
export const A = await load('/src/lib/analysis.ts');
const { parseWav } = await load('/src/lib/audio.ts');
export const { PASSAGES } = await load('/src/lib/passages.ts');
export const { CUE_IDS, MEASURES, toModel } = await load(
  '/src/lib/measures.ts',
);
const data = (f) => resolve(app, 'public/data', f);
const readFile = (u) => new Response(readFileSync(u));
globalThis.fetch = async (u) => readFile(u);
export const eng = await A.createEngines({
  dsp: data('dsp.wasm'),
  alignWasm: data('align.wasm'),
  alignModel: data('align.bin'),
  graphs: Object.fromEntries(PASSAGES.map((p) => [p.id, data(p.graph)])),
});
export const model = JSON.parse(readFileSync(data('m3_model.json'), 'utf8'));
export const { take_error } = JSON.parse(
  readFileSync(resolve(here, '../../data/app/constants.json'), 'utf8'),
);

/** 16-bit mono WAV, so that both paths read identical samples. */
function wav16(x) {
  const b = Buffer.alloc(44 + 2 * x.length);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + 2 * x.length, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24);
  b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(2 * x.length, 40);
  x.forEach((v, i) =>
    b.writeInt16LE(
      Math.max(-32768, Math.min(32767, Math.round(v * 32768))),
      44 + 2 * i,
    ),
  );
  return b;
}
const parse = (b) =>
  parseWav(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));

export const takes = readFileSync(resolve(work, 'manifest.jsonl'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
mkdirSync(resolve(work, 'w16'), { recursive: true });
const lines = [];
for (const t of takes) {
  const rec = parse(readFileSync(t.wav));
  const pcm =
    rec.rate === 16000
      ? rec.samples
      : eng.dsp.resample(rec.samples, rec.rate, 16000);
  const path = resolve(work, 'w16', `${t.id}.wav`);
  writeFileSync(path, wav16(pcm));
  lines.push(
    [t.group, t.speaker, t.id, path, t.text.replace(/\s+/g, ' ')].join('\t'),
  );
  t.passage = `take:${t.id}`;
  eng.graphs[t.passage] = A.parseGraph(readFileSync(t.graph, 'utf8'));
  t.pcm = parse(readFileSync(path)).samples;
}
writeFileSync(resolve(work, 'takes.tsv'), lines.join('\n') + '\n');
const out = resolve(work, 'pipeline.jsonl');
execFileSync(
  cues,
  [
    '--manifest',
    resolve(work, 'takes.tsv'),
    '--cmudict',
    cmudict,
    '--out',
    out,
    '--scale-method',
    '2',
  ],
  { stdio: ['ignore', 'ignore', 'inherit'] },
);
export const theirs = new Map();
export const modes = {};
for (const l of readFileSync(out, 'utf8').split('\n').filter(Boolean)) {
  const j = JSON.parse(l);
  if (j.kind !== 'utterance' || j.status !== 'ok') continue;
  theirs.set(j.utt, j.cues);
  modes[j.quality.align_mode] = (modes[j.quality.align_mode] ?? 0) + 1;
}

/** Absolute difference from the pipeline, in the model's units; NaN where either side has no value. */
export function difference(id, cues, take) {
  const p = theirs.get(take);
  const { app: field, table, model: unit } = MEASURES[id];
  const x = toModel(id, cues[field] ?? NaN);
  // the pipeline writes null where it has no value: not zero
  const raw = p[table] ?? NaN;
  const y = unit === 'ln' ? Math.log(raw) : raw;
  return { x, y, d: Math.abs(x - y), signed: x - y };
}
/** One take's error (standard deviation) of a measurement, in the model's units. */
export function takeSd(id) {
  const i = model.cues.indexOf(id);
  return Math.sqrt(take_error[i][i]) * model.standardisation.scale[i];
}
