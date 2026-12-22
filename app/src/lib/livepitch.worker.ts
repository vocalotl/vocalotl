// Worker of live pitch: the dsp WASM alone (not the aligner), so it is ready at once and the page stays responsive.
// Messages in: init {rate, session}, block {audio, sent, session}, reset {session}. Out: loaded {bytes}, ready {session}, frames
// {frames, revised, sent, session} (sent: performance.now() when the block that produced them arrived at the page, to measure
// latency), error {message}. Live breathiness runs in its own worker (livebreath.worker.ts).
// The WASM is fetched as soon as the worker starts (when a practice screen opens), so listening needs no network.
import { LiveFeed } from './livefeed';
import { liveWorker, type WorkerScope } from './liveworker';

liveWorker(self as unknown as WorkerScope, (d, post) => new LiveFeed(d, post));
