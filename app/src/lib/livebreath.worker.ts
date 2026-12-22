// Worker of live breathiness: the dsp WASM alone, its own instance, so that a reading never delays the live pitch worker.
// Messages in: init {rate, session}, block {audio, session}, reset {session}. Out: loaded {bytes}, ready {session},
// breath {reading, session, upto} (about every 200 ms), error {message}.
import { BreathFeed } from './breathfeed';
import { liveWorker, type WorkerScope } from './liveworker';

liveWorker(
  self as unknown as WorkerScope,
  (d, post) => new BreathFeed(d, post),
);
