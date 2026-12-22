// Runs the app's own take pipeline (app/src/lib/analysis.ts `analyzeTake`: the dsp checks, the aligner, the dsp analysis and the
// recording rule `assessRecording` of app/src/lib/quality.ts) on WAV files in Node, with the built WebAssembly the app ships
// (app/public/data: run `npm --prefix app run prepare-data` after building crates/dsp for wasm32 first). The TypeScript is loaded
// through the app's own Vite config, so this is the app's code, not a port. docs/research/prereg-rejection-rate.md.
//
//   node bench/rejection/assess.mjs MANIFEST.jsonl OUT.jsonl
//
// MANIFEST lines: {"id", "group", "wav", "passage": "rainbow"|...} (an app text) or {"id", "group", "wav", "graph": "PATH"} (a word graph
// written by make_graph.py for the take's own transcript). Optional "cross": ["storm", ...]: the same audio is also run against
// those app texts (a wrong-text reading; recorded as cross results). OUT lines: one per take (and per cross text) with the outcome, the
// excluded measures and the passage statistics. OUT can hold per-clip data: for Common Voice it never leaves the private job.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cwd = process.cwd();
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
const A = await server.ssrLoadModule('/src/lib/analysis.ts');
const { parseWav } = await server.ssrLoadModule('/src/lib/audio.ts');
const { PASSAGES } = await server.ssrLoadModule('/src/lib/passages.ts');
const { stoppedEarly, assessRecording } = await server.ssrLoadModule(
  '/src/lib/quality.ts',
);

const data = (f) => resolve(app, 'public/data', f);
globalThis.fetch = async (u) => new Response(readFileSync(u));
const eng = await A.createEngines({
  dsp: data('dsp.wasm'),
  alignWasm: data('align.wasm'),
  alignModel: data('align.bin'),
  graphs: Object.fromEntries(PASSAGES.map((p) => [p.id, data(p.graph)])),
});

const [manifest, outPath] = process.argv.slice(2).map((p) => resolve(cwd, p));
const lines = readFileSync(manifest, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l));
const out = [];
const t0 = Date.now();

function run(take, passageId) {
  const b = readFileSync(take.wav);
  const rec = parseWav(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
  );
  if (!rec) return { error: 'unreadable' };
  const t = A.analyzeTake(eng, rec.samples, rec.rate, passageId, {});
  if (t.fatal)
    return { fatal: t.fatal.reason, seconds: rec.samples.length / rec.rate };
  const r = t.result;
  const lvl = r.checks.findings.find((f) => f.id === 'level');
  return {
    fatal: null,
    seconds: rec.samples.length / rec.rate,
    excluded: r.quality.excluded,
    notes: r.quality.notes,
    snrDb: r.passage.snrDb,
    levelDbfs: lvl?.value ?? null,
    words: r.passage.wordsFound / r.passage.wordsInScript,
    early: stoppedEarly(r.passage),
    garbage: r.passage.garbageFrac,
    vowelTokens: r.passage.vowelTokens,
  };
}

/// What a fatal take does not return: the gate inputs and every fatal reason (not only the first), from the same checks and
/// alignment the rule saw, so the scoring can recount the outcome under another voice-over-noise limit.
function fatalStats(take, passageId, first) {
  const b = readFileSync(take.wav);
  const rec = parseWav(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
  );
  const checks = eng.dsp.check(rec.samples, rec.rate);
  const lvl = checks.findings.find((f) => f.id === 'level');
  try {
    const pcm =
      rec.rate === A.RATE
        ? rec.samples
        : eng.dsp.resample(rec.samples, rec.rate, A.RATE);
    const { al, iv, graph } = A.alignPassage(eng, pcm, passageId);
    const q = eng.dsp.quality(pcm, A.RATE, {
      speech: iv.speech,
      noise: iv.noise,
    });
    const wordsAt = A.wordsAt(al.visits);
    const passage = {
      wordsInScript: graph.length,
      wordsFound: wordsAt.length,
      wordsAt,
      garbageFrac: iv.garbage / (pcm.length / A.RATE),
      vowelConfMean: 1,
      vowelTokens: 99,
      snrDb: q.snr_db,
    };
    const { fatals } = assessRecording({ checks, passage });
    return {
      fatals: [...new Set([first, ...fatals])],
      levelDbfs: lvl?.value ?? null,
      snrDb: q.snr_db,
      words: passage.wordsFound / passage.wordsInScript,
      early: stoppedEarly(passage),
      garbage: passage.garbageFrac,
    };
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    const { fatals } = assessRecording({ checks, passage: null, error: m });
    return {
      fatals: [...new Set([first, ...fatals])],
      levelDbfs: lvl?.value ?? null,
      snrDb: null,
      pipeline: m,
    };
  }
}

for (const [k, take] of lines.entries()) {
  let pid = take.passage;
  if (!pid) {
    pid = `take:${take.id}`;
    eng.graphs[pid] = A.parseGraph(readFileSync(take.graph, 'utf8'));
  }
  let res;
  try {
    res = run(take, pid);
    if (res.fatal) Object.assign(res, fatalStats(take, pid, res.fatal));
  } catch (e) {
    res = { error: e instanceof Error ? e.message : String(e) };
  }
  out.push({
    id: take.id,
    group: take.group,
    speaker: take.speaker,
    text: take.passage ?? 'own',
    ...res,
  });
  for (const c of take.cross ?? []) {
    let r;
    try {
      r = run(take, c);
    } catch (e) {
      r = { error: e instanceof Error ? e.message : String(e) };
    }
    // every fatal reason, as for the take's own text: a wrong-text run that stops at "noise" first may still be stopped by the gate
    if (r.fatal) Object.assign(r, fatalStats(take, c, r.fatal));
    out.push({
      id: take.id,
      group: take.group,
      speaker: take.speaker,
      text: take.passage,
      cross: c,
      fatal: r.fatal ?? null,
      error: r.error,
      fatals: r.fatals,
      snrDb: r.snrDb,
      words: r.words,
    });
  }
  if (!take.passage) delete eng.graphs[pid];
  if ((k + 1) % 20 === 0)
    console.log(
      `${k + 1} of ${lines.length} takes, ${((Date.now() - t0) / 1000).toFixed(0)} s`,
    );
}
writeFileSync(outPath, out.map((o) => JSON.stringify(o)).join('\n') + '\n');
console.log(
  `${lines.length} takes, ${out.length} lines, ${((Date.now() - t0) / 1000).toFixed(0)} s`,
);
await server.close();
