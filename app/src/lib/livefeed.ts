// What the live-pitch worker does with each message (livepitch.worker.ts), apart from the worker itself so that it can be
// tested and its cost measured (bench/livevq/web/bench_breath.mjs): microphone blocks go to the pitch stream. Live breathiness has
// its own worker (livebreath.worker.ts, breathfeed.ts), so the pitch display never waits for a breathiness reading.
import type { Dsp } from './dsp';
import { PitchStream } from './livepitch';

/** Messages to a live worker. `session` names the session: a worker drops what belongs to another, and every reply carries it. */
export type LiveIn =
  | { type: 'init'; rate: number; session: number }
  | { type: 'reset'; session: number }
  | { type: 'block'; audio: Float32Array; sent: number; session: number };

export class LiveFeed {
  #stream: PitchStream | null = null;
  #session = 0;

  constructor(
    private readonly d: Dsp,
    private readonly post: (m: object) => void,
  ) {}

  handle(m: LiveIn) {
    if (m.type === 'reset') {
      if (m.session === this.#session) this.#stream = null;
      return;
    }
    if (m.type === 'init') {
      this.#stream = new PitchStream((p, r) => this.d.f0TrackVp(p, r), m.rate);
      this.#session = m.session;
      this.post({ type: 'ready', session: m.session });
      return;
    }
    // blocks still on their way after a reset are dropped: nothing would ever read them
    if (!this.#stream || m.session !== this.#session) return;
    const u = this.#stream.push(m.audio);
    if (u)
      this.post({ type: 'frames', ...u, sent: m.sent, session: this.#session });
  }
}
