// The cap on the wait for the noise floor (Settings.floorWaitS): the synthetic criteria K1, K2 and K4 of the amendment of 2026-12-22 in
// docs/research/prereg-live-pitch-round4.md, with the shipped settings and, for comparison, without the cap. Synthetic audio only.
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/floor_wait.ts
import { readFileSync } from 'node:fs';
import { loadDsp } from '../../app/src/lib/dsp.ts';
import {
  PitchStream,
  type Frame,
  type Settings,
} from '../../app/src/lib/livepitch.ts';
import { rng, voice } from './synth.ts';

const RATE = 48000;
const repo = new URL('../../', import.meta.url);
const dsp = await loadDsp(
  readFileSync(new URL('app/public/data/dsp.wasm', repo)),
);
const NO_CAP: Partial<Settings> = { floorWaitS: undefined };

function feed(x: Float32Array, settings: Partial<Settings> = {}, rate = RATE) {
  const s = new PitchStream((p, r) => dsp.f0TrackVp(p, r), rate, settings);
  const revised: Frame[][] = [];
  for (let i = 0; i < x.length; i += 128) {
    const u = s.push(x.subarray(i, i + 128));
    if (u?.revised.length) revised.push(u.revised);
  }
  return { frames: s.cls.frames, revised };
}
const cents = (a: number, b: number) => 1200 * Math.log2(a / b);
const pct = (v: number) => `${(100 * v).toFixed(1)} %`;
let failed = 0;
const verdict = (ok: boolean) => {
  if (!ok) failed++;
  return ok ? 'pass' : 'FAIL';
};

// ---------- K1: held and sung voice, sounding from the first sample ----------
const NOTES = [200, 225, 250, 225, 200, 180];
const NOTE_S = 0.8;
const GLIDE_S = 0.08;
/** The legato phrase: each note glides over 80 ms from the one before; vibrato 5.5 Hz, +/-50 cents. */
const phrase = (t: number) => {
  const k = Math.floor(t / NOTE_S);
  const to = NOTES[k % NOTES.length];
  const from = k ? NOTES[(k - 1) % NOTES.length] : to;
  const f = from * (to / from) ** Math.min(1, (t - k * NOTE_S) / GLIDE_S);
  return f * 2 ** ((50 * Math.sin(2 * Math.PI * 5.5 * t)) / 1200);
};
console.log('K1 held and sung voice');
for (const [name, contour] of [120, 200, 220]
  .map((f): [string, (t: number) => number] => [`${f} Hz`, () => f])
  .concat([['phrase', phrase]]))
  for (const seconds of [5, 10, 30]) {
    const x = voice(contour, seconds, RATE, 40);
    const fr = feed(x).frames;
    const first = fr.findIndex((f) => f.st !== 'gap');
    const rest = fr.slice(110);
    const ok = rest.filter((f) => f.st === 'ok');
    const near =
      ok.filter((f) => Math.abs(cents(f.f, contour(f.i / 100))) <= 100).length /
      Math.max(1, ok.length);
    const share = ok.length / rest.length;
    const before = feed(x, NO_CAP).frames.filter((f) => f.st !== 'gap').length;
    console.log(
      `  ${name} ${seconds} s: first drawn ${first}, counted from 1.10 s ${pct(share)}, within 100 cents ${pct(near)}; without the cap ${before} of ${fr.length} frames drawn: ${verdict(first >= 100 && first <= 115 && share >= 0.95 && near >= 0.95)}`,
    );
  }

// ---------- K2: syllables over a steady hum ----------
const SYL = [190, 254, 150, 220, 170, 240, 160, 230];
const ON_S = 0.25;
const EVERY_S = 0.37;
const START_S = 0.5;
const syllable = (t: number) => {
  const k = Math.floor((t - START_S) / EVERY_S);
  return t >= START_S && t - START_S - k * EVERY_S < ON_S
    ? SYL[k % SYL.length]
    : 0;
};
const rmsTo = (x: Float32Array, level: number) => {
  const g = level / Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
  return x.map((v) => v * g);
};
const white = (n: number, seed: number) => {
  const r = rng(seed);
  return Float32Array.from({ length: n }, () => 2 * r() - 1);
};
/** The syllables, silent in between (the generator's quiet noise there is left out, so that only the background is heard). */
const syllables = (seconds: number) =>
  voice(syllable, seconds, RATE, 41).map((v, i) =>
    syllable(i / RATE) > 0 ? v : 0,
  );
function hum(f: number, db: number, seconds: number) {
  const n = Math.round(seconds * RATE);
  const h = rmsTo(
    Float32Array.from({ length: n }, (_, i) =>
      [1, 2, 3, 4, 5].reduce(
        (a, k) => a + Math.sin((2 * Math.PI * f * k * i) / RATE) / k,
        0,
      ),
    ),
    10 ** (db / 20),
  );
  const w = rmsTo(white(n, 42), 10 ** ((db - 20) / 20));
  return h.map((v, i) => v + w[i]);
}
function drawnSyllables(fr: Frame[]) {
  let n = 0;
  let drawn = 0;
  for (let k = 0; ; k++) {
    const t0 = START_S + k * EVERY_S;
    if (Math.round((t0 + ON_S) * 100) > fr.length) break;
    if (t0 <= 1.1) continue;
    const s = fr.slice(Math.round(t0 * 100), Math.round((t0 + ON_S) * 100));
    n++;
    if (
      s.filter(
        (f) =>
          f.st === 'ok' && Math.abs(cents(f.f, SYL[k % SYL.length])) <= 100,
      ).length >=
      s.length / 2
    )
      drawn++;
  }
  return { n, drawn };
}
console.log('K2 speech over hum');
const speech = syllables(30);
for (const f of [100, 120, 180])
  for (const db of [-60, -50, -40]) {
    const h = hum(f, db, 30);
    const x = speech.map((v, i) => v + h[i]);
    const { n, drawn } = drawnSyllables(feed(x).frames);
    const b = drawnSyllables(feed(x, NO_CAP).frames);
    console.log(
      `  hum ${f} Hz at ${db} dBFS: ${drawn} of ${n} syllables drawn; without the cap ${b.drawn}: ${verdict(drawn >= 0.9 * n)}`,
    );
  }

// ---------- K4: speech that starts after a pause is the same frame for frame ----------
function wav(path: string) {
  const b = readFileSync(new URL(path, repo));
  let o = 12;
  while (b.toString('ascii', o, o + 4) !== 'data')
    o += 8 + b.readUInt32LE(o + 4);
  return Float32Array.from(
    { length: b.readUInt32LE(o + 4) / 2 },
    (_, i) => b.readInt16LE(o + 8 + 2 * i) / 32768,
  );
}
console.log('K4 speech after a pause, with and without the cap');
const room = rmsTo(white(speech.length, 43), 10 ** (-60 / 20));
for (const [name, x, rate] of [
  ['fixture.wav', wav('app/tests/fixtures/fixture.wav'), 16000],
  ['mic.wav', wav('app/tests/fixtures/mic.wav'), 16000],
  [
    'syllables after 0.5 s of room noise',
    speech.map((v, i) => v + room[i]),
    RATE,
  ],
] as [string, Float32Array, number][]) {
  const a = feed(x, {}, rate);
  const b = feed(x, NO_CAP, rate);
  const drawn = a.frames.filter((f) => f.st !== 'gap').length;
  console.log(
    `  ${name}: ${a.frames.length} frames, ${drawn} drawn: ${verdict(drawn > 0 && JSON.stringify(a) === JSON.stringify(b))}`,
  );
}
console.log(failed ? `${failed} FAILED` : 'all pass');
process.exitCode = failed ? 1 : 0;
