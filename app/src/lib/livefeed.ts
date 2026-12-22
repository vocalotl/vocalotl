// What the live-pitch worker does with each message (livepitch.worker.ts), apart from the worker itself so that it can be
// tested and its cost measured (bench/livevq/web/bench_breath.mjs): microphone blocks go to the pitch stream, and about
// every 200 ms the audio gathered since goes to live breathiness.
import type { BreathReading, Dsp } from './dsp';
import { PitchStream } from './livepitch';

export type LiveIn =
  | { type: 'init'; rate: number }
  | { type: 'reset' }
  | { type: 'block'; audio: Float32Array; sent: number };

const BREATH_EVERY_MS = 200;

const concat = (parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

export class LiveFeed {
  #stream: PitchStream | null = null;
  #pending: Float32Array[] = [];
  #lastBreath = 0;

  constructor(
    private readonly d: Dsp,
    private readonly post: (m: object) => void,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** Samples held for the next breathiness reading. */
  get pendingSamples(): number {
    return this.#pending.reduce((n, p) => n + p.length, 0);
  }

  handle(m: LiveIn) {
    if (m.type === 'reset') {
      this.#stream = null;
      this.#pending = [];
      this.d.breathClose();
      return;
    }
    if (m.type === 'init') {
      this.#pending = [];
      this.#lastBreath = this.now();
      this.d.breathOpen(m.rate);
      this.#stream = new PitchStream((p, r) => this.d.f0TrackVp(p, r), m.rate);
      this.post({ type: 'ready' });
      return;
    }
    // blocks still on their way after a reset are dropped: nothing would ever read them
    if (!this.#stream) return;
    this.#pending.push(m.audio);
    const u = this.#stream.push(m.audio);
    if (u) this.post({ type: 'frames', ...u, sent: m.sent });
    if (this.now() - this.#lastBreath >= BREATH_EVERY_MS) {
      this.#lastBreath = this.now();
      const reading: BreathReading | null = this.d.breathPush(concat(this.#pending));
      this.#pending = [];
      this.post({ type: 'breath', reading });
    }
  }
}
