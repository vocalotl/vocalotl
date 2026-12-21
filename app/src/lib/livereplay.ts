// Replay of the last REPLAY_S seconds of a Live session: a ring buffer of microphone blocks, kept in memory only.
// Stored at 16 kHz, 16-bit (docs/design/live.md round 2, row 13), so the cap is about 1.9 MB.
import { STORE_RATE, toInt16 } from './pcm';

export const REPLAY_S = 60;

/** Linear resampling of a block of samples, for a stream at `from` Hz to `to` Hz. */
export function resample(x: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return x;
  const n = Math.floor((x.length * to) / from);
  const out = new Float32Array(n);
  const k = from / to;
  for (let i = 0; i < n; i++) {
    const p = i * k;
    const j = Math.floor(p);
    const f = p - j;
    out[i] = x[j] * (1 - f) + (x[Math.min(j + 1, x.length - 1)] ?? 0) * f;
  }
  return out;
}

export class ReplayBuffer {
  #cap = REPLAY_S * STORE_RATE;
  #buf = new Int16Array(this.#cap);
  #len = 0;
  #end = 0;

  constructor(private readonly rate: number) {}

  /** Add a block from the microphone (at the stream's rate). */
  push(block: Float32Array) {
    const x = toInt16(resample(block, this.rate, STORE_RATE));
    for (let i = 0; i < x.length; i++) {
      this.#buf[this.#end] = x[i];
      this.#end = (this.#end + 1) % this.#cap;
    }
    this.#len = Math.min(this.#cap, this.#len + x.length);
  }

  get seconds() {
    return this.#len / STORE_RATE;
  }

  /** The kept audio, oldest first. */
  take(): Int16Array {
    const out = new Int16Array(this.#len);
    const start = (this.#end - this.#len + this.#cap) % this.#cap;
    for (let i = 0; i < this.#len; i++) out[i] = this.#buf[(start + i) % this.#cap];
    return out;
  }
}
