// Where the part C candidate's cents error against offline pYIN comes from (docs/research/live-octave-ref-breath-floor-results.md,
// section of 2026-12-22), on synthetic inputs only: the app's test recording (app/tests/fixtures/fixture.wav, a synthetic voice reading
// the Rainbow Passage) and the synthetic vowels, steps and glides. Removes one stage at a time and sweeps One Euro. Decides nothing.
//   node --import ./bench/livepitch/ts-resolve.mjs --experimental-transform-types bench/livepitch/partc_rms.ts
// Needs app/public/data/dsp.wasm (as eval3.ts).
import { readFileSync } from 'node:fs';
import { loadDsp } from '../../app/src/lib/dsp.ts';
import { PitchStream } from '../../app/src/lib/livepitch.ts';
import {
  run,
  score,
  settingsOf,
  type Raw,
  type Item,
  type Spec,
} from './eval2.ts';
import { LEAD_S, glide, steady, step, voice } from './synth.ts';

const dsp = await loadDsp(readFileSync('app/public/data/dsp.wasm'));
const tracked = (x: Float32Array): Raw => {
  const raw: Raw = { f: [], vp: [], db: [] };
  const s = new PitchStream(
    (p, r) => dsp.f0TrackVp(p, r),
    16000,
    {},
    (f, vp, db) => {
      raw.f.push(f);
      raw.vp.push(vp);
      raw.db.push(db);
    },
  );
  for (let i = 0; i < x.length; i += 128) s.push(x.subarray(i, i + 128));
  return raw;
};
const offline = (x: Float32Array) => Array.from(dsp.f0Track(x, 16000));
const item = (
  kind: Item['kind'],
  x: Float32Array,
  extra: Partial<Item> = {},
): Item => ({ kind, name: kind, raw: tracked(x), ref: offline(x), ...extra });
const b = readFileSync('app/tests/fixtures/fixture.wav');
let o = 12;
while (b.toString('ascii', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4);
const all = Float32Array.from(
  { length: b.readUInt32LE(o + 4) / 2 },
  (_, i) => b.readInt16LE(o + 8 + 2 * i) / 32768,
);
const speech = item('speech', all.subarray(13 * 16000), { cond: 'clean' }); // after the sound check: the read passage
const synth: Item[] = [];
for (const base of [120, 175, 240, 310]) {
  const add = (
    kind: Item['kind'],
    c: (t: number) => number,
    dur: number,
    size?: number,
  ) =>
    synth.push(
      item(kind, voice(c, dur, 16000, 9000 + synth.length), { base, size }),
    );
  add('steady', steady(base), 3 + LEAD_S);
  for (const s of [-12, -7, -5, -3, 3, 5, 7, 12])
    add('step', step(base, s), 2 + LEAD_S, s);
  for (const s of [-12, 12]) add('glide', glide(base, s), 2 + LEAD_S, s);
}
const frozen = JSON.parse(readFileSync('bench/livepitch/frozen3.json', 'utf8'));
const C: Spec = frozen.C.candidate.spec;
const R: Spec = frozen.C.comparator.spec;

function breakdown(spec: Spec) {
  const { ref, raw } = speech;
  const y = run(raw, settingsOf(spec)).y;
  const abs: number[] = [];
  for (let i = 0; i < Math.min(ref.length, y.length); i++)
    if (ref[i] > 0 && y[i] > 0)
      abs.push(Math.abs(1200 * Math.log2(y[i] / ref[i])));
  abs.sort((p, q) => p - q);
  const share = (f: (v: number) => boolean) =>
    (100 * abs.filter(f).length) / abs.length;
  const rms = Math.sqrt(abs.reduce((s, v) => s + v * v, 0) / abs.length);
  return {
    rms,
    median: abs[abs.length >> 1],
    within50: share((v) => v <= 50),
    octave: share(
      (v) => Math.abs(v - 1200) <= 150 || Math.abs(v - 2400) <= 150,
    ),
  };
}

// added noise: pink, 20 dB under the voiced level, seeded
let e = 0,
  m = 0;
speech.ref.forEach((f, i) => {
  if (f > 0)
    for (
      let k = i * 160;
      k < Math.min((i + 1) * 160, all.length - 13 * 16000);
      k++
    ) {
      e += all[13 * 16000 + k] ** 2;
      m++;
    }
});
let seed = 3,
  b0 = 0,
  b1 = 0,
  b2 = 0;
const nz = Float32Array.from({ length: all.length - 13 * 16000 }, () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  const w = (seed / 2 ** 32) * 2 - 1;
  b0 = 0.99765 * b0 + w * 0.099046;
  b1 = 0.963 * b1 + w * 0.2965164;
  b2 = 0.57 * b2 + w * 1.0526913;
  return b0 + b1 + b2 + w * 0.1848;
});
const g =
  Math.sqrt(e / m) /
  10 /
  Math.sqrt(nz.reduce((a, v) => a + v * v, 0) / nz.length);
const noisy: Item = {
  kind: 'speech',
  name: 'n',
  cond: 'snr20',
  raw: tracked(all.subarray(13 * 16000).map((v, i) => v + g * nz[i])),
  ref: speech.ref,
};
const st = (f: number) => 12 * Math.log2(f);
function lagFit(spec: Spec) {
  const y = run(speech.raw, settingsOf(spec)).y;
  const at = (d: number) => {
    let s = 0,
      n = 0;
    for (let i = d; i < Math.min(speech.ref.length, y.length); i++)
      if (y[i] > 0 && speech.ref[i - d] > 0 && speech.ref[i] > 0) {
        s += (100 * (st(y[i]) - st(speech.ref[i - d]))) ** 2;
        n++;
      }
    return Math.sqrt(s / n).toFixed(0);
  };
  // squared error by how fast the reference was moving over the last 50 ms
  const by: Record<string, [number, number]> = {};
  let tot = 0,
    age = 0;
  for (let i = 0; i < Math.min(speech.ref.length, y.length); i++) {
    const r = speech.ref[i];
    age = r > 0 ? age + 1 : 0;
    if (!(r > 0 && y[i] > 0)) continue;
    const prev = speech.ref.slice(Math.max(0, i - 5), i).filter((f) => f > 0);
    const move = prev.length
      ? Math.max(...prev.map((f) => Math.abs(st(f) - st(r))))
      : 0;
    const k =
      age <= 10
        ? 'first 100 ms of a voiced run'
        : move > 3
          ? 'jump >3 st in 50 ms'
          : move > 1
            ? 'move 1-3 st in 50 ms'
            : 'move <= 1 st';
    const v = (100 * (st(y[i]) - st(r))) ** 2;
    by[k] ??= [0, 0];
    by[k][0] += v;
    by[k][1]++;
    tot += v;
  }
  return {
    delays: [0, 1, 2, 3, 4, 5, 6, 8]
      .map((d) => `${d * 10}ms:${at(d)}`)
      .join(' '),
    by: Object.entries(by)
      .map(
        ([k, [v, n]]) =>
          `${k}: ${n} fr ${tot ? ((100 * v) / tot).toFixed(0) : 0}%`,
      )
      .join(' | '),
  };
}
const row2 = (label: string, spec: Spec, detail = false) => {
  const d = breakdown(spec);
  const a = score([speech, ...synth], (r) => run(r, settingsOf(spec)));
  const n = score([noisy], (r) => run(r, settingsOf(spec)));
  console.log(
    `${label} | rms ${d.rms.toFixed(1)} median ${d.median.toFixed(1)} within50 ${d.within50.toFixed(1)}% octave errors ${d.octave.toFixed(1)}% | missed ${(100 * a.missed.clean).toFixed(1)}% | 20 dB: rms ${n.rmsCents.snr20.toFixed(0)} glitch ${n.glitch.snr20.toFixed(1)}/min | synth jitter ${a.jitter.toFixed(1)} step ${a.stepLag} glide ${a.glideLag.toFixed(0)}`,
  );
  if (detail) {
    const l = lagFit(spec);
    console.log('    rms against the reference delayed by ' + l.delays);
    console.log('    ' + l.by);
  }
};
row2('shipped (round 2)', R, true);
row2('gated (candidate)', C, true);
row2('gated, no One Euro', { ...C, oneEuro: null }, true);
row2('gated, no median, One Euro', { ...C, medianN: 1 }, true);
row2(
  'gated, no One Euro, no median',
  { ...C, oneEuro: null, medianN: 1 },
  true,
);
for (const beta of [2, 5, 10, 50]) {
  row2(`gated, median 3, beta ${beta}`, {
    ...C,
    oneEuro: { minCutoff: 0.5, beta },
  });
  row2(`gated, no median, beta ${beta}`, {
    ...C,
    medianN: 1,
    oneEuro: { minCutoff: 0.5, beta },
  });
}
