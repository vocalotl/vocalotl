// What the live breathiness worker (livebreath.worker.ts) does with each message, apart from the worker itself so that it can be
// tested and its cost measured (bench/livevq/web/bench_breath.mjs). Breathiness runs in its own worker, not in the live pitch worker:
// a reading can take tens of milliseconds on a slow phone, and the pitch display must never wait for it. Each microphone block goes to
// the session as it comes (breathAudio: the session measures ahead what it can of a voiced run that goes on), and about every 200 ms
// the session is read (breathPush with no samples). The readings are those of feeding all the audio at each reading
// (crates/dsp/src/livebreath.rs, test measuring_ahead_changes_no_reading). Each reading says how many samples of its session it
// has taken in (`upto`), from which the page knows how far behind the worker is (liveclient.ts).
import type { BreathReading, Dsp } from './dsp';
import type { LiveIn } from './livefeed';

export const BREATH_EVERY_MS = 200;
const NONE = new Float32Array(0);

export class BreathFeed {
  #open = false;
  #last = 0;
  #session = 0;
  #upto = 0;

  constructor(
    private readonly d: Dsp,
    private readonly post: (m: object) => void,
    private readonly now: () => number = () => performance.now(),
  ) {}

  handle(m: LiveIn) {
    if (m.type === 'reset') {
      if (m.session !== this.#session) return;
      if (this.#open) this.d.breathClose();
      this.#open = false;
      return;
    }
    if (m.type === 'init') {
      this.d.breathOpen(m.rate);
      this.#open = true;
      this.#session = m.session;
      this.#upto = 0;
      this.#last = this.now();
      this.post({ type: 'ready', session: m.session });
      return;
    }
    // blocks still on their way after a reset are dropped: nothing would ever read them
    if (!this.#open || m.session !== this.#session) return;
    this.#upto += m.audio.length;
    this.d.breathAudio(m.audio);
    if (this.now() - this.#last >= BREATH_EVERY_MS) {
      this.#last = this.now();
      const reading: BreathReading | null = this.d.breathPush(NONE);
      this.post({
        type: 'breath',
        reading,
        session: this.#session,
        upto: this.#upto,
      });
    }
  }
}
