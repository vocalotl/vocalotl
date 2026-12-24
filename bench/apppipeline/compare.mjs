// The app's path (dsp.wasm, analyzeRecording: its robust alignment) against the batch pipeline (vocalotl-cues: strict
// alignment when every word is known) on the same 16 kHz recordings: median and worst absolute difference per
// measurement, in the model's units and as a share of the one-take error (data/app/constants.json `take_error`).
// The one-recording form of this is app/src/lib/m3cues.test.ts. Public corpora only.
//
//   node bench/apppipeline/compare.mjs WORK VOCALOTL_CUES CMUDICT
//
// WORK holds manifest.jsonl of devtakes.py. Prints a table; writes nothing outside WORK.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [work, cues, cmudict] = process.argv.slice(2).map((p) => resolve(p));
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
const { parseWav } = await load('/src/lib/audio.ts');
const { PASSAGES } = await load('/src/lib/passages.ts');
const { CUE_IDS, MEASURES, toModel } = await load('/src/lib/measures.ts');
const data = (f) => resolve(app, 'public/data', f);
const readFile = (u) => new Response(readFileSync(u));
globalThis.fetch = async (u) => readFile(u);
const eng = await A.createEngines({
  dsp: data('dsp.wasm'),
  alignWasm: data('align.wasm'),
  alignModel: data('align.bin'),
  graphs: Object.fromEntries(PASSAGES.map((p) => [p.id, data(p.graph)])),
});
const model = JSON.parse(readFileSync(data('m3_model.json'), 'utf8'));
const { take_error } = JSON.parse(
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

const takes = readFileSync(resolve(work, 'manifest.jsonl'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
mkdirSync(resolve(work, 'w16'), { recursive: true });
const ours = new Map();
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
  const pid = `take:${t.id}`;
  eng.graphs[pid] = A.parseGraph(readFileSync(t.graph, 'utf8'));
  try {
    const r = A.analyzeRecording(
      eng,
      parse(readFileSync(path)).samples,
      16000,
      pid,
    );
    ours.set(t.id, r.cues);
  } catch (e) {
    console.log(`app: no result for ${t.id}: ${e.message}`);
  }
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
const theirs = new Map();
const modes = {};
for (const l of readFileSync(out, 'utf8').split('\n').filter(Boolean)) {
  const j = JSON.parse(l);
  if (j.kind !== 'utterance' || j.status !== 'ok') continue;
  theirs.set(j.utt, j.cues);
  modes[j.quality.align_mode] = (modes[j.quality.align_mode] ?? 0) + 1;
}

const rows = Object.fromEntries(CUE_IDS.map((id) => [id, []]));
let both = 0;
for (const t of takes) {
  const a = ours.get(t.id);
  const p = theirs.get(t.id);
  if (!a || !p) continue;
  both++;
  for (const id of CUE_IDS) {
    const { app: field, table, model: unit } = MEASURES[id];
    const x = toModel(id, a[field] ?? NaN);
    const y = unit === 'ln' ? Math.log(p[table]) : p[table];
    if (Number.isFinite(x) && Number.isFinite(y))
      rows[id].push({ d: Math.abs(x - y), signed: x - y, take: t.id });
    else if (Number.isFinite(x) !== Number.isFinite(y))
      console.log(`${id}: only one side has a value for ${t.id}`);
  }
}
console.log(
  `${takes.length} takes, ${both} with both results; pipeline alignment ${JSON.stringify(modes)}\n`,
);
console.log(
  '| measurement | n | median | worst | one-take error (SD) | worst / error | takes over 0.1 | worst take |\n|---|---|---|---|---|---|---|---|',
);
for (const id of CUE_IDS) {
  const i = model.cues.indexOf(id);
  const sd = Math.sqrt(take_error[i][i]) * model.standardisation.scale[i];
  const r = rows[id].sort((a, b) => a.d - b.d);
  const n = r.length;
  const median = n ? (r[(n - 1) >> 1].d + r[n >> 1].d) / 2 : NaN;
  const worst = r.at(-1) ?? { d: NaN, take: '' };
  console.log(
    `| ${id} | ${n} | ${median.toPrecision(3)} | ${worst.d.toPrecision(3)} | ${sd.toPrecision(3)} | ${(worst.d / sd).toFixed(3)} | ${r.filter((x) => x.d > sd / 10).length} | ${worst.take} |`,
  );
}
await server.close();
