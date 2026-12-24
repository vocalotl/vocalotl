// The app's path (dsp.wasm, analyzeRecording: its robust alignment) against the batch pipeline (vocalotl-cues: strict
// alignment when every word is known) on the same 16 kHz recordings: median and worst absolute difference per
// measurement, in the model's units and as a share of the one-take error (data/app/constants.json `take_error`).
// The one-recording form of this is app/src/lib/m3cues.test.ts. Public corpora only.
//
//   node bench/apppipeline/compare.mjs WORK VOCALOTL_CUES CMUDICT
//
// WORK holds manifest.jsonl of devtakes.py. Prints a table; writes nothing outside WORK.
import {
  A,
  CUE_IDS,
  difference,
  eng,
  modes,
  server,
  takeSd,
  takes,
  theirs,
} from './common.mjs';

const ours = new Map();
for (const t of takes) {
  try {
    ours.set(t.id, A.analyzeRecording(eng, t.pcm, 16000, t.passage).cues);
  } catch (e) {
    console.log(`app: no result for ${t.id}: ${e.message}`);
  }
}

const rows = Object.fromEntries(CUE_IDS.map((id) => [id, []]));
let both = 0;
for (const t of takes) {
  const a = ours.get(t.id);
  if (!a || !theirs.get(t.id)) continue;
  both++;
  for (const id of CUE_IDS) {
    const { x, y, d, signed } = difference(id, a, t.id);
    if (Number.isFinite(x) && Number.isFinite(y))
      rows[id].push({ d, signed, take: t.id });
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
  const sd = takeSd(id);
  const r = rows[id].sort((a, b) => a.d - b.d);
  const n = r.length;
  const median = n ? (r[(n - 1) >> 1].d + r[n >> 1].d) / 2 : NaN;
  const worst = r.at(-1) ?? { d: NaN, take: '' };
  console.log(
    `| ${id} | ${n} | ${median.toPrecision(3)} | ${worst.d.toPrecision(3)} | ${sd.toPrecision(3)} | ${(worst.d / sd).toFixed(3)} | ${r.filter((x) => x.d > sd / 10).length} | ${worst.take} |`,
  );
}
await server.close();
