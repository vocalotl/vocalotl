// Worker of live pitch: the dsp WASM alone (not the aligner), so it is ready at once and the page stays responsive.
// Messages in: init {rate}, block {audio}. Out: frames {frames, revised, sent} (t: performance.now() when the block that
// produced them arrived at the worker, to measure latency), breath {reading} (live breathiness, about every 200 ms), ready.
import { loadDsp, type BreathReading } from './dsp';
import { PitchStream } from './livepitch';

export type LiveIn =
  | { type: 'init'; rate: number }
  | { type: 'reset' }
  | { type: 'block'; audio: Float32Array; sent: number };

let stream: PitchStream | null = null;
const BREATH_EVERY_MS = 200;
let pending: Float32Array[] = [];
let pendingF0: number[] = [];
let pendingVp: number[] = [];
let lastBreath = 0;
const concat = (parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};
const base = new URL(
  'data/',
  (self as unknown as { location: Location }).location.href.replace(
    /assets\/[^/]*$/,
    '',
  ),
);
const dsp = fetch(new URL('dsp.wasm', base).href)
  .then((r) => r.arrayBuffer())
  .then(loadDsp);
// The WASM is fetched as soon as the worker starts (when a practice screen opens), so listening needs no network.
void dsp.then(() =>
  self.postMessage({
    type: 'loaded',
    bytes: performance
      .getEntriesByType('resource')
      .filter((r) => /\/data\//.test(r.name))
      .reduce((a, r) => a + (r as PerformanceResourceTiming).decodedBodySize, 0),
  }),
);

self.onmessage = async (e: MessageEvent<LiveIn>) => {
  const m = e.data;
  const d = await dsp;
  if (m.type === 'reset') {
    stream = null;
    d.breathClose();
    return;
  }
  if (m.type === 'init') {
    pending = [];
    pendingF0 = [];
    pendingVp = [];
    lastBreath = performance.now();
    d.breathOpen(m.rate);
    stream = new PitchStream(
      (p, r) => d.f0TrackVp(p, r),
      m.rate,
      {},
      (f, p) => {
        pendingF0.push(f);
        pendingVp.push(p);
      },
    );
    self.postMessage({ type: 'ready' });
    return;
  }
  pending.push(m.audio);
  const u = stream?.push(m.audio);
  if (u) self.postMessage({ type: 'frames', ...u, sent: m.sent });
  if (stream && performance.now() - lastBreath >= BREATH_EVERY_MS) {
    lastBreath = performance.now();
    const reading: BreathReading | null = d.breathPush(concat(pending), Float32Array.from(pendingF0), Float32Array.from(pendingVp));
    pending = [];
    pendingF0 = [];
    pendingVp = [];
    self.postMessage({ type: 'breath', reading });
  }
};
