// Copies the WASM modules and data the app needs into public/data (gitignored).
// The dsp WASM is built from source first: (cd ../crates/dsp && cargo build --release --target wasm32-unknown-unknown).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDspThresholds } from './dsp-thresholds.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '../..');
const out = path.join(here, '../public/data');
fs.mkdirSync(out, { recursive: true });

const copy = (from, to) => {
  const src = path.join(root, from);
  if (!fs.existsSync(src)) {
    throw new Error(
      `missing ${from}. The dsp WASM is built first: (cd crates/dsp && cargo build --release --target wasm32-unknown-unknown)`,
    );
  }
  fs.copyFileSync(src, path.join(out, to));
};
copy(
  'crates/dsp/target/wasm32-unknown-unknown/release/vocalotl_dsp.wasm',
  'dsp.wasm',
);
fs.writeFileSync(
  path.join(out, 'thresholds.json'),
  JSON.stringify(readDspThresholds(root)),
);
copy('crates/align/models/vocalotl_align.wasm', 'align.wasm');
copy('crates/align/models/align.bin', 'align.bin');
// The live vowel labeller (docs/research/live-vowels-3-results.md), loaded only by live resonance, which no screen shows yet. The one before it
// (livevowel.bin) stays in crates/align/models as the baseline of the studies.
copy('crates/align/models/livevowel3.bin', 'livevowel.bin');
// Every passage (crates/align/data/passages.json): its text and its word graph (train/make_passage_graphs.py).
copy('crates/align/data/passages.json', 'passages.json');
for (const p of JSON.parse(
  fs.readFileSync(path.join(root, 'crates/align/data/passages.json'), 'utf8'),
).passages) {
  copy(`crates/align/data/${p.graph}`, p.graph);
  copy(`crates/align/data/${p.text}`, p.text);
}
// M3c: the frozen voice-quality model (aggregates only), written by bench/m3/export_app.py and committed.
copy('bench/m3/m3_model.json', 'm3_model.json');

// The map voices, built and committed by data/reference/build.py.
copy('data/app/voices.json', 'voices.json');

await import('./notices.mjs');
