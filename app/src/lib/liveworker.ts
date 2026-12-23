// What the live workers (livepitch, livebreath and livevowel.worker.ts) do around their feed: load the dsp WASM at once, say when it
// is loaded and with how many bytes, hand each message to the feed, and say so when anything fails. A rejected promise in a worker
// raises no `error` event on the page's side, so failures are posted (liveclient.ts).
import { loadDsp, type Dsp } from './dsp';
import type { LiveIn } from './livefeed';

export interface WorkerScope {
  location: { href: string };
  postMessage(m: object): void;
  onmessage: ((e: MessageEvent<LiveIn>) => void) | null;
}

type Feed = { handle(m: LiveIn): void };

export function liveWorker(
  scope: WorkerScope,
  make: (d: Dsp, post: (m: object) => void, data: URL) => Feed | Promise<Feed>,
) {
  const base = new URL(
    'data/',
    scope.location.href.replace(/assets\/[^/]*$/, ''),
  );
  const post = (m: object) => scope.postMessage(m);
  const fail = (e: unknown) => post({ type: 'error', message: String(e) });
  const dsp = fetch(new URL('dsp.wasm', base).href)
    .then((r) => {
      if (!r.ok) throw new Error(`dsp.wasm: ${r.status}`);
      return r.arrayBuffer();
    })
    .then(loadDsp);
  const feed = dsp.then((d) => make(d, post, base));
  void feed.then(
    () =>
      post({
        type: 'loaded',
        bytes: performance
          .getEntriesByType('resource')
          .filter((r) => /\/data\//.test(r.name))
          .reduce(
            (a, r) => a + (r as PerformanceResourceTiming).decodedBodySize,
            0,
          ),
      }),
    fail,
  );
  scope.onmessage = (e) => {
    // a failed load is already reported
    void feed.then(
      (f) => {
        try {
          f.handle(e.data);
        } catch (x) {
          fail(x);
        }
      },
      () => {},
    );
  };
}
