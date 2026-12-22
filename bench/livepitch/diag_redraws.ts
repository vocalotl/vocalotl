// Diagnosis (explore speech): how often the classifier before 2026-12-21 redrew shown frames.
//   node --experimental-transform-types bench/livepitch/diag_redraws.ts WORK/speech/explore/*.wav
import { readFileSync } from 'node:fs';
import { loadDsp } from '../../app/src/lib/dsp.ts';
import { PitchStream, st } from './current_livepitch.ts';
const dsp = await loadDsp(
  readFileSync(new URL('../../app/public/data/dsp.wasm', import.meta.url)),
);
function readWav(p: string): [Float32Array, number] {
  const b = readFileSync(p);
  let o = 12;
  let rate = 16000;
  let data: Float32Array | null = null;
  while (o < b.length) {
    const id = b.toString('ascii', o, o + 4);
    const n = b.readUInt32LE(o + 4);
    if (id === 'fmt ') rate = b.readUInt32LE(o + 12);
    if (id === 'data') {
      data = new Float32Array(n / 2);
      for (let i = 0; i < n / 2; i++)
        data[i] = b.readInt16LE(o + 8 + 2 * i) / 32768;
    }
    o += 8 + n + (n & 1);
  }
  return [data!, rate];
}
for (const p of process.argv.slice(2)) {
  const [x, rate] = readWav(p);
  const ref = Array.from(dsp.f0Track(x, rate));
  const s = new PitchStream((a, r) => dsp.f0Track(a, r), rate);
  let rev = 0,
    revFrames = 0;
  for (let i = 0; i < x.length; i += 128) {
    const u = s.push(x.subarray(i, i + 128));
    if (u?.revisedFrom != null) {
      rev++;
      revFrames += s.cls.frames.length - u.revisedFrom;
    }
  }
  const fr = s.cls.frames;
  const min = fr.length / 6000;
  let flagGood = 0,
    voicedGood = 0,
    oct = 0,
    uns = 0;
  for (const f of fr) {
    const r = ref[f.i] ?? 0;
    if (f.f > 0 && r > 0 && Math.abs(st(f.f, r)) < 1) {
      voicedGood++;
      if (f.st !== 'ok') flagGood++;
    }
    if (f.st === 'oct') oct++;
    if (f.st === 'unsure') uns++;
  }
  console.log(
    p.split('/').pop(),
    `min ${min.toFixed(2)} revisions/min ${(rev / min).toFixed(1)} frames rewritten/rev ${(revFrames / Math.max(1, rev)).toFixed(1)} correct-but-flagged(final) ${((100 * flagGood) / voicedGood).toFixed(1)}% oct ${oct} unsure ${uns}`,
  );
}
