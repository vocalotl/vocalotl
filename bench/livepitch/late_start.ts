// Why a recording that starts inside a voice draws nothing for seconds (docs/research/live-pitch-round5-results.md, addendum on late
// first drawings). Describes the shipped line; tunes and decides nothing.
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/late_start.ts          (synthetic only)
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/late_start.ts WORK     (and round 5's cuts)
// WORK holds the explore audio of fetch5.py (never the confirm set); the cuts and the noise are those of eval5.ts. Prints pooled figures only.
import { existsSync, readdirSync } from 'node:fs';
import { Classifier, type Settings } from '../../app/src/lib/livepitch.ts';
import { hash, phrases, readWav, rms, tracker, underWay } from './eval5.ts';
import type { Raw } from './eval2.ts';
import { rng, voice } from './synth.ts';

const RATE = 16000;
/** Every voice that sounds on from the start is on screen by then: the 1 s wait for the floor, a run of 80 ms, one update. */
const LATE = 112;
/** A frame this far over the recording's quiet level is speech; a "voiced" one below it is the room (mains hum). */
const OVER_DB = 10;

interface Cut {
  raw: Raw;
  /** Offline pitch of the clean audio (0: unvoiced) and the level of the clean audio (dBFS), per frame. */
  ref: number[];
  clean: number[];
  /** The quiet level (dBFS) of the whole recording, and of the clean one. */
  quiet: number;
  quietClean: number;
}
type Why = 'drawn' | 'wait' | 'speechFloor' | 'level' | 'short' | 'untracked';
/** What the shipped classifier did with each frame, and the update that first drew something (the cut's length when none did). */
function replay(c: Cut, settings: Partial<Settings> = {}) {
  const cls = new Classifier(settings);
  const n = c.raw.f.length;
  let first = n;
  const why = c.raw.f.map((f, i): Why => {
    cls.push(f, c.raw.vp[i], c.raw.db[i]);
    if (first === n && cls.frames.some((x) => x.st !== 'gap')) first = i;
    if (!(f > 0)) return 'untracked';
    const floor = cls.floorDb;
    if (floor === null)
      return i < 100 * (settings.floorWaitS ?? 1) ? 'wait' : 'short';
    if (c.raw.db[i] - floor < 10)
      return floor > c.quiet + OVER_DB ? 'speechFloor' : 'level';
    return 'short'; // the gate let it pass: not drawn, it was in a run under 80 ms
  });
  cls.frames.forEach((x, i) => {
    if (x.st !== 'gap') why[i] = 'drawn';
  });
  return { why, first, floorDb: cls.floorDb };
}
type Tally = Record<Why | 'voice' | 'room' | 'none', number>;
const tally = (): Tally => ({
  voice: 0,
  drawn: 0,
  wait: 0,
  speechFloor: 0,
  level: 0,
  short: 0,
  untracked: 0,
  room: 0,
  none: 0,
});
const isVoice = (c: Cut, i: number) =>
  c.ref[i] > 0 && c.clean[i] >= c.quietClean + OVER_DB;
function count(c: Cut, why: Why[], to: number, t: Tally) {
  for (let i = 0; i < to; i++) {
    if (isVoice(c, i)) {
      t.voice++;
      t[why[i]]++;
    } else if (c.ref[i] > 0) t.room++;
    else t.none++;
  }
}
/** Is there a voice of 80 ms or more, all of it after the 1 s wait and before the first drawing's run? */
function voiceAfterWait(c: Cut, why: Why[]) {
  const end = why.includes('drawn') ? why.indexOf('drawn') : why.length;
  let run = 0;
  for (let i = 100; i < end; i++) {
    run = isVoice(c, i) ? run + 1 : 0;
    if (run >= 8) return true;
  }
  return false;
}
const pc = (a: number, b: number) =>
  `${((100 * a) / Math.max(1, b)).toFixed(1)} %`;
const q = (v: number[], p: number) =>
  [...v].sort((a, b) => a - b)[
    Math.min(v.length - 1, Math.floor(p * v.length))
  ];
const show = (t: Tally) =>
  `voiced speech ${t.voice} frames: drawn ${pc(t.drawn, t.voice)}, withheld by the wait for a floor ${pc(t.wait, t.voice)}, by a floor formed from speech ${pc(t.speechFloor, t.voice)}, ` +
  `under 10 dB over a true floor ${pc(t.level, t.voice)}, run under 80 ms ${pc(t.short, t.voice)}, not tracked ${pc(t.untracked, t.voice)}; no voice ${t.none}, room tone the reference calls voiced ${t.room}`;

const t = await tracker();

// ---------- synthetic: one item per cause ----------
/** Segments [from, to, Hz, dBFS] of a voice, hiss (Hz 0) or 60 Hz hum (Hz 60) over a room of white noise (`noiseDb`, dBFS). */
type Seg = [number, number, number, number];
function make(segs: Seg[], seconds: number, noiseDb = -65): Float32Array {
  const r = rng(77);
  const n = Math.round(seconds * RATE);
  const x = Float32Array.from(
    { length: n },
    () => Math.sqrt(3) * 10 ** (noiseDb / 20) * (2 * r() - 1),
  );
  for (const [a, b, hz, db] of segs) {
    const len = Math.round((b - a) * RATE);
    const y =
      hz === 0
        ? Float32Array.from({ length: len }, () => 2 * r() - 1)
        : hz === 60
          ? Float32Array.from(
              { length: len },
              (_, i) =>
                Math.sin((2 * Math.PI * 60 * i) / RATE) +
                0.5 * Math.sin((2 * Math.PI * 120 * i) / RATE),
            )
          : voice(() => hz, b - a, RATE, 9);
    const g = 10 ** (db / 20) / rms(y);
    y.forEach((v, i) => (x[Math.round(a * RATE) + i] += g * v));
  }
  return x;
}
let failed = 0;
function item(
  name: string,
  x: Float32Array,
  clean: Float32Array,
  quiet: number,
  quietClean: number,
  want: (r: ReturnType<typeof replay>, t: Tally) => boolean,
) {
  const raw = t.tracked(x);
  const n = raw.f.length;
  const cl = t.tracked(clean);
  const c: Cut = {
    raw,
    ref: t.offline(clean).slice(0, n),
    clean: cl.db,
    quiet,
    quietClean,
  };
  const r = replay(c);
  const o = tally();
  count(c, r.why, r.first, o);
  const ok = want(r, o);
  if (!ok) failed++;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${name}: first drawn at ${(r.first / 100).toFixed(2)} s${r.first === n ? ' (never)' : ''}\n       ${show(o)}`,
  );
}
const one = (
  name: string,
  segs: Seg[],
  seconds: number,
  want: Parameters<typeof item>[5],
  room = -65,
) =>
  item(
    name,
    make(segs, seconds, room),
    make(segs, seconds, room),
    room,
    room,
    want,
  );
const V = -23;
one(
  'control: a voice that sounds on',
  [[0, 3, 150, V]],
  3,
  (r) => r.first >= 100 && r.first <= LATE,
);
one(
  'a phrase that ends inside the 1 s wait, then a pause',
  [
    [0, 0.5, 150, V],
    [1.6, 3, 150, V],
  ],
  3,
  (r, o) => r.first > 160 && o.wait >= 40 && o.speechFloor === 0,
);
one(
  'a phrase that ends 30 ms after the wait, then a pause',
  [
    [0, 1.03, 150, V],
    [1.4, 3, 150, V],
  ],
  3,
  (r, o) => r.first > 140 && o.wait >= 90 && o.short > 0,
);
one(
  'a fricative gives the first floor (6 dB under the voice), the voice goes on',
  [
    [0, 0.3, 150, V],
    [0.3, 0.42, 0, V - 6],
    [0.42, 4, 150, V],
  ],
  4,
  (r, o) => r.first === r.why.length && o.speechFloor > 300,
);
one(
  'the same fricative after a 100 ms pause',
  [
    [0, 0.2, 150, V],
    [0.3, 0.42, 0, V - 6],
    [0.42, 4, 150, V],
  ],
  4,
  (r) => r.first < 60,
);
one(
  '60 Hz room tone after a phrase: the reference calls it voiced, the gate leaves it out',
  [
    [0, 0.3, 105, V],
    [0.4, 3.2, 60, -52],
    [3.2, 4, 105, V],
  ],
  4,
  (r, o) => r.first > 320 && o.room > 200 && o.level + o.speechFloor < 10,
  -56,
);
one(
  'syllables of 40 ms after the wait',
  [
    [0, 0.4, 150, V],
    ...Array.from(
      { length: 6 },
      (_, k): Seg => [1.05 + 0.2 * k, 1.09 + 0.2 * k, 150, V],
    ),
    [2.4, 3, 150, V],
  ],
  3,
  (r, o) => r.first > 240 && o.short + o.untracked > 20,
);
const quietSegs: Seg[] = [
  [0, 0.4, 150, V],
  [1, 1.6, 150, V - 22],
  [2, 3, 150, V],
];
item(
  'a quiet syllable (22 dB down) in noise 20 dB under the voice',
  make(quietSegs, 3, V - 20),
  make(quietSegs, 3),
  V - 20,
  -65,
  (r, o) => r.first > 200 && o.untracked + o.level > 30,
);

// ---------- round 5's explore cuts ----------
const work = process.argv[2];
if (work) {
  if (existsSync(`${work}/speech/confirm`))
    throw new Error('the confirm speakers are not to be read');
  const noises = readdirSync(`${work}/noise/explore`)
    .filter((n) => n.endsWith('.wav'))
    .sort();
  const level = (x: Float32Array, k: number) =>
    20 *
    Math.log10(
      rms(x.subarray(Math.max(0, k * 160 - 200), k * 160 + 200)) + 1e-6,
    );
  const cuts: Record<string, Cut[]> = { clean: [], snr20: [] };
  for (const w of readdirSync(`${work}/speech/explore`)
    .filter((n) => n.endsWith('.wav'))
    .sort()) {
    const x = readWav(`${work}/speech/explore/${w}`);
    const ref = t.offline(x);
    const voiced: number[] = [];
    ref.forEach((f, i) => {
      if (f > 0)
        for (
          let j = Math.max(0, (i - 1) * 160);
          j < Math.min(x.length, (i + 1) * 160);
          j++
        )
          voiced.push(x[j]);
    });
    const r = rng(hash(`livepitch5:explore:${w}`)); // as eval5.ts stage1
    const nAll = readWav(
      `${work}/noise/explore/${noises[Math.floor(r() * noises.length)]}`,
    );
    const off = Math.floor(r() * nAll.length);
    const nz = Float32Array.from(
      { length: x.length },
      (_, i) => nAll[(off + i) % nAll.length],
    );
    const g = rms(Float32Array.from(voiced)) / 10 / rms(nz);
    const y = x.map((v, i) => v + g * nz[i]);
    // the quiet level: the 5th percentile of the frame levels, without the digital silence between utterances
    const quiet = (z: Float32Array) =>
      q(
        ref.map((_, k) => level(z, k)).filter((d) => d > -110),
        0.05,
      );
    const quietClean = quiet(x);
    for (const [cond, z] of [
      ['clean', x],
      ['snr20', y],
    ] as const)
      for (const a of underWay(ref)) {
        const at = (s: Float32Array) => s.subarray(a * 160, (a + 400) * 160);
        cuts[cond].push({
          raw: t.tracked(at(z)),
          ref: phrases(ref).ref.slice(a, a + 400),
          clean: Array.from({ length: 400 }, (_, k) => level(at(x), k)),
          quiet: cond === 'clean' ? quietClean : quiet(z),
          quietClean,
        });
      }
  }
  for (const [cond, cs] of Object.entries(cuts)) {
    const all = tally();
    const late = tally();
    const first: number[] = [];
    let n = 0;
    let after = 0;
    const lost: number[] = [];
    for (const c of cs) {
      const r = replay(c);
      first.push(r.first);
      count(c, r.why, c.raw.f.length, all);
      if (r.first <= LATE) continue;
      n++;
      if (voiceAfterWait(c, r.why)) after++;
      const o = tally();
      count(c, r.why, r.first, o);
      count(c, r.why, r.first, late);
      lost.push(o.voice - o.drawn);
    }
    const over = first.filter((v) => v > LATE);
    console.log(
      `\n${cond}: ${cs.length} cuts, first drawn median ${q(first, 0.5) * 10} ms, p90 ${q(first, 0.9) * 10}, longest ${Math.max(...first) * 10}; later than ${LATE * 10} ms: ${n} (${first.filter((v) => v > 150).length} over 1.5 s, ${first.filter((v) => v > 200).length} over 2 s)`,
    );
    console.log(
      `  late cuts: median ${q(over, 0.5) * 10} ms; voiced speech withheld before the first drawing, median ${q(lost, 0.5) * 10} ms, most ${Math.max(...lost) * 10} ms; with a voiced run of 80 ms or more after the wait: ${after}, without (a pause): ${n - after}`,
    );
    console.log(
      `  before the first drawing, late cuts: ${show(late)}\n  whole cuts, all: ${show(all)}`,
    );
    for (const floorWaitS of [0.5, 0.3, 0.2, 0.1]) {
      const o = tally();
      const f = cs.map((c) => {
        const r = replay(c, { floorWaitS });
        count(c, r.why, c.raw.f.length, o);
        return r.first;
      });
      console.log(
        `  if the wait were ${floorWaitS} s (description only): late ${f.filter((v) => v > LATE).length}, median ${q(f, 0.5) * 10} ms, voiced speech drawn ${pc(o.drawn, o.voice)}`,
      );
    }
  }
}
if (failed) {
  console.error(`${failed} FAILED`);
  process.exitCode = 1;
}
