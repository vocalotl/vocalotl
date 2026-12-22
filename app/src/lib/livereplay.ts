// Replay of the last REPLAY_S seconds of a Live session: a ring buffer of microphone blocks, kept in memory only.
// Stored at 16 kHz, 16-bit (docs/design/live.md round 2, row 13), so the cap is about 1.9 MB.
import { STORE_RATE, toInt16 } from './pcm';

export const REPLAY_S = 60;

const HALF = 16;

/** Streaming windowed-sinc resampler: the position carries from block to block and the low-pass keeps what is above the new Nyquist out. */
export class Resampler {
  readonly #step: number;
  readonly #cut: number;
  #tail = new Float32Array(2 * HALF);
  #pos = HALF;

  constructor(from: number, to: number) {
    this.#step = from / to;
    this.#cut = Math.min(1, to / from) * 0.92;
  }

  push(block: Float32Array): Float32Array {
    const x = new Float32Array(this.#tail.length + block.length);
    x.set(this.#tail);
    x.set(block, this.#tail.length);
    const out: number[] = [];
    let p = this.#pos;
    while (Math.floor(p) + HALF < x.length) {
      const c = Math.floor(p);
      let acc = 0;
      for (let j = c - HALF + 1; j <= c + HALF; j++) {
        const t = p - j;
        const a = this.#cut * t;
        const sinc = t === 0 ? 1 : Math.sin(Math.PI * a) / (Math.PI * a);
        const w = 0.5 + 0.5 * Math.cos((Math.PI * t) / HALF);
        acc += x[j] * this.#cut * sinc * w;
      }
      out.push(acc);
      p += this.#step;
    }
    const keep = Math.max(0, Math.floor(p) - HALF + 1);
    this.#tail = x.slice(keep);
    this.#pos = p - keep;
    return Float32Array.from(out);
  }
}

export class ReplayBuffer {
  #cap = REPLAY_S * STORE_RATE;
  #buf = new Int16Array(this.#cap);
  #len = 0;
  #end = 0;

  readonly #resampler: Resampler;

  constructor(rate: number) {
    this.#resampler = new Resampler(rate, STORE_RATE);
  }

  /** Add a block from the microphone (at the stream's rate). */
  push(block: Float32Array) {
    const x = toInt16(this.#resampler.push(block));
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
    for (let i = 0; i < this.#len; i++)
      out[i] = this.#buf[(start + i) % this.#cap];
    return out;
  }
}
