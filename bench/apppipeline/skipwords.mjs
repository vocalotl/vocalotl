// Analysis only, after the study of docs/research/prereg-app-alignment.md, on the same takes: which "Heard as" outcomes
// differ between the robust and the strict path and why, and which words the robust path skips and whether they are
// there. Public corpora only; prints to the job log, writes nothing outside WORK.
//
//   node bench/apppipeline/skipwords.mjs WORK VOCALOTL_CUES CMUDICT
import { resolve } from 'node:path';
import { A, CUE_IDS, app, eng, load, model, server, takes } from './common.mjs';

const { STRICT, HOP } = await load(
  resolve(app, '../crates/align/web/align.js'),
);
const { perceptionView } = await load('/src/lib/perception.ts');
const { heardUse } = await load('/src/lib/quality.ts');
const align = eng.aligner.align.bind(eng.aligner);
let override = {};
let last = null;
eng.aligner.align = (lp, T, o) => (last = align(lp, T, { ...o, ...override }));
function measure(t, over) {
  override = over;
  try {
    return { r: A.analyzeRecording(eng, t.pcm, 16000, t.passage), al: last };
  } catch (e) {
    return { error: e.message, al: last };
  } finally {
    override = {};
  }
}
const frames = (s) => Math.round((s.end - s.start) / HOP);
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const q = (v, p) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.round(p * (s.length - 1))] : NaN;
};
const FUNCTION = new Set(
  'a an and are as at be but by for from had has have he her his i if in is it its of on or she so than that the their them then there they this to was we were what when which who will with would you'.split(
    ' ',
  ),
);
const num = (x) => (Number.isFinite(x) ? Number(x.toFixed(3)) : null);

const found = []; // every skipped word
const others = []; // strict confidence of every word the robust path keeps
for (const t of takes) {
  const robust = measure(t, {});
  const strict = measure(t, STRICT);
  if (!robust.r || !strict.r) continue;
  const graph = eng.graphs[t.passage];
  const text = t.text.trim().split(/\s+/);
  const a = perceptionView(model, robust.r);
  const b = perceptionView(model, strict.r);
  if (a.kind !== b.kind) {
    const side = ({ r }, view) => {
      const u = heardUse(r);
      return {
        outcome: view.kind,
        none: u.none,
        leftOut: u.leftOut,
        factor: num(u.factor),
        vowelTokens: r.passage.vowelTokens,
        wordsFound: r.passage.wordsFound,
        snrDb: num(r.passage.snrDb),
        sHz: num(r.cues.sPeakHzMedian),
        cues: Object.fromEntries(
          CUE_IDS.map((id) => [
            id,
            num(view.cues?.find((c) => c.meta.id === id)?.value),
          ]),
        ),
        unusual: view.unusual?.map((x) => `${x.name} ${x.text} ${x.tag}`),
      };
    };
    console.log(
      `OUTCOME ${t.id} ${JSON.stringify({ app: side(robust, a), strict: side(strict, b) })}`,
    );
  }
  const visited = new Set(robust.al.visits.map((v) => v.word));
  const sv = new Map(strict.al.visits.map((v) => [v.word, v]));
  const phones = (al, w) =>
    al.segs.filter((s) => s.kind === 'phone' && s.word === w);
  for (const [w, v] of sv) if (visited.has(w)) others.push(v.conf);
  for (let w = 0; w < graph.length; w++) {
    if (visited.has(w)) continue;
    const s = phones(strict.al, w);
    const i = strict.al.segs.indexOf(s[0]);
    const j = strict.al.segs.indexOf(s[s.length - 1]);
    const pause = (x) => (x?.kind === 'sil' ? frames(x) : 0);
    // what the robust path has between the kept words around this one
    let lo = w - 1;
    while (lo >= 0 && !visited.has(lo)) lo--;
    const prev = robust.al.segs.findLastIndex(
      (x) => x.kind === 'phone' && x.word === lo,
    );
    const between = [];
    for (let k = prev + 1; k < robust.al.segs.length; k++) {
      const x = robust.al.segs[k];
      if (x.kind === 'phone') break;
      between.push(`${x.kind} ${frames(x)}`);
    }
    const ranks = [...sv.values()].map((v) => v.conf);
    const rank = ranks.filter((c) => c < sv.get(w).conf).length / ranks.length;
    const word = text.length === graph.length ? text[w] : `#${w}`;
    const item = {
      take: t.id,
      word,
      index: w,
      of: graph.length,
      function: FUNCTION.has(word.toLowerCase().replace(/[^a-z']/g, '')),
      phones: graph[w][0].length,
      punctuation:
        w === 0 || /[.?!;:,]$/.test(text[w - 1] ?? '')
          ? 'starts a phrase'
          : w === graph.length - 1 || /[.?!;:,]$/.test(word)
            ? 'ends a phrase'
            : '',
      pauseBefore: pause(strict.al.segs[i - 1]),
      pauseAfter: pause(strict.al.segs[j + 1]),
      strictFrames: s.map(frames),
      conf: num(sv.get(w).conf),
      gop: num(mean(s.map((x) => x.gop))),
      rankInTake: num(rank),
      robustInstead: between.join(', ') || 'nothing',
    };
    found.push(item);
    console.log(`SKIP ${JSON.stringify(item)}`);
  }
}
console.log(
  `\nWords kept: strict confidence median ${num(q(others, 0.5))}, 10th percentile ${num(q(others, 0.1))}, n ${others.length}.`,
);
console.log(
  `Words skipped: ${found.length}; strict confidence median ${num(q(found.map((x) => x.conf), 0.5))}; at or above the kept words' 10th percentile: ${found.filter((x) => x.conf >= q(others, 0.1)).length}; function words ${found.filter((x) => x.function).length}; three phones or fewer ${found.filter((x) => x.phones <= 3).length}; every phone at the 4-frame floor or under ${found.filter((x) => x.strictFrames.every((n) => n <= 4)).length}.`,
);
await server.close();
