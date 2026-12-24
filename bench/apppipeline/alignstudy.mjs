// The study of docs/research/prereg-app-alignment.md on the takes of devtakes.py: what the robust path does that the
// strict one does not, how far "Heard as" moves between them, the candidate rule against the batch pipeline, and the
// time of a second decode. Public corpora only; prints tables, writes nothing outside WORK.
//
//   node bench/apppipeline/alignstudy.mjs WORK VOCALOTL_CUES CMUDICT
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  A,
  CUE_IDS,
  app,
  difference,
  eng,
  load,
  model,
  server,
  takeSd,
  takes,
  theirs,
} from './common.mjs';

const { STRICT, DEFAULTS, HOP } = await load(
  resolve(app, '../crates/align/web/align.js'),
);
const { perceptionView } = await load('/src/lib/perception.ts');
const RUN_LIMIT = 12; // frames; fixed in the study's file
const align = eng.aligner.align.bind(eng.aligner);
let override = {};
let last = null;
eng.aligner.align = (lp, T, o) => (last = align(lp, T, { ...o, ...override }));

function measure(t, over) {
  override = over;
  try {
    return {
      r: A.analyzeRecording(eng, t.pcm, 16000, t.passage),
      al: last,
    };
  } catch (e) {
    return { error: e.message, al: last };
  } finally {
    override = {};
  }
}

/** What the robust path does, and where it differs from the strict one. */
function paths(words, robust, strict) {
  const visited = robust.visits.map((v) => v.word);
  const once = new Set(visited);
  const runs = robust.segs
    .filter((s) => s.kind === 'garbage')
    .map((s) => Math.round((s.end - s.start) / HOP));
  const variant = new Map(strict.visits.map((v) => [v.word, v.variant]));
  const other = robust.visits.filter((v) => variant.get(v.word) !== v.variant);
  const at = new Map(
    strict.segs
      .filter((s) => s.kind === 'phone')
      .map((s) => [`${s.word}/${s.variant}/${s.phone}`, s]),
  );
  const shifts = [];
  for (const s of robust.segs.filter((x) => x.kind === 'phone')) {
    const q = at.get(`${s.word}/${s.variant}/${s.phone}`);
    if (!q) continue;
    for (const k of ['start', 'end'])
      shifts.push(Math.abs(Math.round((s[k] - q[k]) / HOP)));
  }
  return {
    words,
    skips: words - once.size,
    repeats: visited.length - once.size,
    runs,
    other: other.length,
    moved: shifts.filter((x) => x > 0).length,
    edges: shifts.length,
    most: Math.max(0, ...shifts),
  };
}
const covered = (p, limit) =>
  !p.skips && !p.repeats && p.runs.every((n) => n < limit);
const quantile = (v, q) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.round(q * (s.length - 1))] : NaN;
};

const all = [];
for (const t of takes) {
  if (!theirs.get(t.id)) continue;
  const robust = measure(t, {});
  const strict = measure(t, STRICT);
  if (!robust.r || !strict.r) {
    console.log(`${t.id}: ${robust.error ?? strict.error}`);
    continue;
  }
  const words = eng.graphs[t.passage].length;
  const p = paths(words, robust.al, strict.al);
  const pick = covered(p, RUN_LIMIT) ? strict.r : robust.r;
  all.push({ t, p, robust: robust.r, strict: strict.r, pick });
}

const differs = (x) =>
  CUE_IDS.some(
    (id) => difference(id, x.robust.cues, x.t.id).d > takeSd(id) / 10,
  );
console.log(`\n### What the robust path does (${all.length} takes)\n`);
console.log(
  '| takes | n | with a skip | skipped words, median / most | with a repeat | with garbage | garbage runs, median / 90 % / longest (frames) | with another pronunciation | with a moved phone edge | share of edges moved | largest move, median / longest (frames) |\n|---|---|---|---|---|---|---|---|---|---|---|',
);
for (const [name, set] of [
  ['differ by over 0.1', all.filter(differs)],
  ['the others', all.filter((x) => !differs(x))],
]) {
  const n = (f) => set.filter(f).length;
  const runs = set.flatMap((x) => x.p.runs);
  const sum = (f) => set.reduce((a, x) => a + f(x), 0);
  console.log(
    `| ${name} | ${set.length} | ${n((x) => x.p.skips)} | ${quantile(set.map((x) => x.p.skips), 0.5)} / ${quantile(set.map((x) => x.p.skips), 1)} of ${quantile(set.map((x) => x.p.words), 0.5)} | ${n((x) => x.p.repeats)} | ${n((x) => x.p.runs.length)} | ${quantile(runs, 0.5)} / ${quantile(runs, 0.9)} / ${quantile(runs, 1)} | ${n((x) => x.p.other)} | ${n((x) => x.p.moved)} | ${(sum((x) => x.p.moved) / sum((x) => x.p.edges)).toFixed(3)} | ${quantile(set.map((x) => x.p.most), 0.5)} / ${quantile(set.map((x) => x.p.most), 1)} |`,
  );
}

console.log('\n### "Heard as", strict against robust\n');
const moves = [];
let headings = 0;
let kinds = 0;
for (const x of all) {
  const a = perceptionView(model, x.robust);
  const b = perceptionView(model, x.strict);
  if (a.kind !== b.kind) kinds++;
  if (a.kind !== 'estimate' || b.kind !== 'estimate') continue;
  moves.push(Math.abs(a.heard.at - b.heard.at) / (a.heard.hi - a.heard.lo));
  if (a.title !== b.title) headings++;
}
console.log(
  `${moves.length} takes with an estimate both ways: moved by a median of ${(100 * quantile(moves, 0.5)).toFixed(1)} % of the range, 90 % of takes by at most ${(100 * quantile(moves, 0.9)).toFixed(1)} %, worst ${(100 * quantile(moves, 1)).toFixed(1)} %. Heading changed: ${headings}. Another outcome: ${kinds}.`,
);

console.log('\n### The candidate against the pipeline\n');
console.log(
  `Takes the rule covers: ${all.filter((x) => x.pick === x.strict).length} of ${all.length} (run limit 4 frames: ${all.filter((x) => covered(x.p, 4)).length}; 24: ${all.filter((x) => covered(x.p, 24)).length}).\n`,
);
console.log(
  '| measurement | worst / error today | worst / error candidate | takes over 0.1 today | candidate |\n|---|---|---|---|---|',
);
let before = 0;
let after = 0;
for (const id of CUE_IDS) {
  const of = (k) =>
    all
      .map((x) => difference(id, x[k].cues, x.t.id).d / takeSd(id))
      .filter(Number.isFinite);
  const a = of('robust');
  const b = of('pick');
  const over = (v) => v.filter((x) => x > 0.1).length;
  before += over(a);
  after += over(b);
  console.log(
    `| ${id} | ${Math.max(...a).toFixed(3)} | ${Math.max(...b).toFixed(3)} | ${over(a)} | ${over(b)} |`,
  );
}
const same = all.filter((x) =>
  CUE_IDS.every(
    (id) => !(difference(id, x.pick.cues, x.t.id).d > takeSd(id) / 10),
  ),
).length;
console.log(
  `\nPairs over 0.1: ${before} today, ${after} with the candidate. Takes within 0.1 on every measurement: ${all.length - all.filter(differs).length} today, ${same} with the candidate.`,
);

// The added time: one strict decode of 30 s in Chromium, the CPU slowed 4 times.
const { chromium } = await import(
  resolve(app, 'node_modules/playwright/index.mjs')
);
const browser = await chromium.launch();
const page = await browser.newPage();
const file = (f) => readFileSync(resolve(app, f));
const long = takes.reduce((a, b) => (b.pcm.length > a.pcm.length ? b : a));
const pcm = long.pcm.slice(0, 30 * 16000);
const served = {
  '/': ['text/html', '<!doctype html><title>t</title>'],
  '/align.js': ['text/javascript', file('../crates/align/web/align.js')],
  '/align.wasm': ['application/wasm', file('public/data/align.wasm')],
  '/align.bin': ['application/octet-stream', file('public/data/align.bin')],
  '/pcm': ['application/octet-stream', Buffer.from(pcm.buffer)],
};
await page.route('http://study.invalid/**', (route) => {
  const [contentType, body] = served[new URL(route.request().url()).pathname];
  return route.fulfill({ contentType, body });
});
await page.goto('http://study.invalid/');
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const times = await page.evaluate(
  async ([graph, DEFAULTS, STRICT]) => {
    const { loadAligner } = await import('/align.js');
    const eng = await loadAligner('/align.wasm', '/align.bin');
    const x = new Float32Array(await (await fetch('/pcm')).arrayBuffer());
    const t0 = performance.now();
    const { T, lp } = eng.posteriors(x);
    const posteriors = performance.now() - t0;
    eng.setGraph(graph, DEFAULTS.d);
    const run = (o) => {
      const v = [];
      for (let i = 0; i < 5; i++) {
        const s = performance.now();
        eng.align(lp, T, o);
        v.push(performance.now() - s);
      }
      return v.sort((a, b) => a - b)[2];
    };
    return {
      posteriors,
      robust: run(DEFAULTS),
      strict: run({ ...DEFAULTS, ...STRICT }),
    };
  },
  [eng.graphs[long.passage], DEFAULTS, STRICT],
);
console.log(
  `\n### Time, Chromium with the CPU slowed 4 times, ${(pcm.length / 16000).toFixed(1)} s of ${long.id}\n\nPosteriors ${Math.round(times.posteriors)} ms, robust decode ${Math.round(times.robust)} ms, strict decode (the addition) ${Math.round(times.strict)} ms (medians of 5).`,
);
await browser.close();
await server.close();
