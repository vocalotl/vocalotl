// The band-limit check of the app (crates/dsp checks, through app/src/lib/dsp.ts loaded with the app's Vite config) on every
// version of every take, with two builds of the dsp WebAssembly: the rule before the change and the rule after it.
// docs/research/prereg-band-limit.md.
//
//   node bench/bandlimit/bands.mjs BEFORE.wasm AFTER.wasm MANIFEST.jsonl OUT.jsonl
//
// MANIFEST: bench/bandlimit/variants.py output. OUT lines: {"id", "group", "speaker", "variant", "rate", "before": {"status",
// "value"}, "after": {...}}; status is "none" when the check gave no band-limit finding (no pause of 0.6 s). OUT holds per-take
// data: for Common Voice it never leaves the private job.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cwd = process.cwd();
const [beforeWasm, afterWasm, manifest, outPath] = process.argv
  .slice(2)
  .map((p) => resolve(cwd, p));
const app = resolve(here, '../../app');
process.chdir(app);
const { createServer } = await import(
  resolve(app, 'node_modules/vite/dist/node/index.js')
);
const server = await createServer({
  root: app,
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
});
const { loadDsp } = await server.ssrLoadModule('/src/lib/dsp.ts');
const { parseWav } = await server.ssrLoadModule('/src/lib/audio.ts');
const dsp = {
  before: await loadDsp(readFileSync(beforeWasm)),
  after: await loadDsp(readFileSync(afterWasm)),
};

const band = (d, x, rate) => {
  const f = d.check(x, rate).findings.find((f) => f.id === 'bandlimit');
  return f
    ? { status: f.status, value: f.value }
    : { status: 'none', value: null };
};
const lines = readFileSync(manifest, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
const out = [];
const t0 = Date.now();
for (const [k, t] of lines.entries()) {
  const b = readFileSync(t.wav);
  const rec = parseWav(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
  );
  const row = {
    id: t.id,
    group: t.group,
    speaker: t.speaker,
    variant: t.variant,
    rate: rec.rate,
  };
  for (const w of ['before', 'after']) {
    try {
      row[w] = band(dsp[w], rec.samples, rec.rate);
    } catch (e) {
      row[w] = { status: 'error', value: null };
    }
  }
  out.push(row);
  if ((k + 1) % 200 === 0)
    console.log(
      `${k + 1} of ${lines.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`,
    );
}
writeFileSync(outPath, out.map((o) => JSON.stringify(o)).join('\n') + '\n');
console.log(
  `${lines.length} versions, ${((Date.now() - t0) / 1000).toFixed(0)} s`,
);
await server.close();
