// Worker of live breathiness: the dsp WASM alone, its own instance, so that a reading never delays the live pitch worker.
// Messages in: init {rate}, block {audio}, reset. Out: ready, breath {reading} (about every 200 ms).
import { loadDsp } from './dsp';
import { BreathFeed } from './breathfeed';
import type { LiveIn } from './livefeed';

const base = new URL(
  'data/',
  (self as unknown as { location: Location }).location.href.replace(
    /assets\/[^/]*$/,
    '',
  ),
);
const feed = fetch(new URL('dsp.wasm', base).href)
  .then((r) => r.arrayBuffer())
  .then(loadDsp)
  .then((d) => new BreathFeed(d, (m) => self.postMessage(m)));
self.onmessage = async (e: MessageEvent<LiveIn>) => {
  (await feed).handle(e.data);
};
