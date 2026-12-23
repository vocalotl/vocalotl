// The page's side of the live vowel worker for one session: microphone blocks go in, dots come back on the session's
// timeline (s since its first block, as the pitch frames count). Like the breathiness stream it is optional: audio goes to it
// only once it is ready, a worker that fails gives no more dots, and one too far behind gets a new stream.
import type { Dot } from './livedots';

/** With this much audio sent and not yet taken in, the stream is dropped and started again (s): the queue stays bounded. */
export const DOT_BACKLOG_S = 3;

let streams = 0;

export class DotStream {
  dots: Dot[] = [];
  /** How far (s of the session) the labeller has listened; null while it is not there. */
  heardS: number | null = null;
  #id = 0;
  #on = false;
  /** Microphone samples of the session so far, and where the worker's stream began among them. */
  #seen = 0;
  #base = 0;
  #sent = 0;
  #taken = 0;
  readonly #listener = (e: Event) => this.#message(e as MessageEvent);

  constructor(
    private readonly worker: { w: Worker; failed: Promise<never> },
    private readonly rate: number,
    private readonly onChange: () => void,
    private readonly keepS: number,
  ) {
    worker.w.addEventListener('message', this.#listener);
    worker.failed.catch(() => {
      this.#on = false;
      this.heardS = null;
      this.onChange();
    });
    this.#init();
  }

  #init() {
    this.#id = ++streams;
    this.#on = false;
    this.#sent = 0;
    this.#taken = 0;
    this.worker.w.postMessage({
      type: 'init',
      rate: this.rate,
      session: this.#id,
    });
  }

  #message(e: MessageEvent) {
    const m = e.data as
      | { type: 'ready'; session: number }
      | { type: 'loaded' | 'error'; session?: undefined }
      | { type: 'vowels'; dots: Dot[]; session: number; upto: number };
    if (m.session !== this.#id) return;
    if (m.type === 'ready') this.#on = true;
    if (m.type !== 'vowels') return;
    this.#taken = m.upto;
    const offset = this.#base / this.rate;
    this.heardS = offset + m.upto / this.rate;
    this.dots.push(...m.dots.map((d) => ({ t: offset + d.t, v: d.v })));
    const from = this.heardS - this.keepS;
    while (this.dots.length && this.dots[0].t < from) this.dots.shift();
    this.onChange();
  }

  /** Call with every microphone block of the session, before its buffer is given away. */
  block(audio: Float32Array) {
    this.#seen += audio.length;
    if (!this.#on) return;
    if (this.#sent - this.#taken > DOT_BACKLOG_S * this.rate) {
      this.worker.w.postMessage({ type: 'reset', session: this.#id });
      this.heardS = null;
      this.#init();
      return;
    }
    if (!this.#sent) this.#base = this.#seen - audio.length;
    this.#sent += audio.length;
    const copy = audio.slice();
    this.worker.w.postMessage(
      { type: 'block', audio: copy, sent: 0, session: this.#id },
      [copy.buffer],
    );
  }

  stop() {
    this.worker.w.removeEventListener('message', this.#listener);
    this.worker.w.postMessage({ type: 'reset', session: this.#id });
  }
}
