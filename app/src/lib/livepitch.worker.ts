// Worker of live pitch: the dsp WASM alone (not the aligner), so it is ready at once and the page stays responsive.
// Messages in: init {rate}, block {audio}. Out: frames {frames, revised, sent} (t: performance.now() when the block that
// produced them arrived at the worker, to measure latency), ready. Live breathiness runs in its own worker (livebreath.worker.ts).
import { loadDsp } from './dsp';
import { LiveFeed, type LiveIn } from './livefeed';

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

const feed = dsp.then((d) => new LiveFeed(d, (m) => self.postMessage(m)));
self.onmessage = async (e: MessageEvent<LiveIn>) => {
  (await feed).handle(e.data);
};
