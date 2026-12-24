// The page's side of one stream of microphone audio to a live worker. Audio goes to it once it says it is ready; a worker
// too far behind gets a new stream; one that stops answering is dropped, which ends it as a failed one.

/** With this much audio sent and not yet taken in, the stream is dropped and started again (s): the queue stays bounded. */
export const BACKLOG_S = 3;
/** A worker with a block unanswered for this long is given up (ms). */
export const SILENT_MS = 5000;
/** Blocks arrive every few milliseconds: after a longer pause the page was not running, and the wait is timed anew (ms). */
const PAUSE_MS = 1000;

export interface StreamWorker {
  w: Worker;
  failed: Promise<never>;
  drop(): void;
}

export interface Reply {
  type: string;
  session?: number;
  /** Samples of its stream the worker has taken in. */
  upto?: number;
}

let streams = 0;

export class LiveStream<R extends Reply> {
  /** Resolves when the worker first says it is ready for audio. */
  readonly ready: Promise<void>;
  #answered!: () => void;
  #id = 0;
  #on = false;
  #gone = false;
  /** Microphone samples so far, and where the worker's stream began among them. */
  #seen = 0;
  #base = 0;
  #sent = 0;
  #taken = 0;
  /** When the first block not answered yet was sent, and when the last block came. */
  #waiting: number | null = null;
  #last = 0;
  readonly #listener = (e: Event) =>
    this.#message((e as MessageEvent).data as R);

  constructor(
    private readonly worker: StreamWorker,
    private readonly rate: number,
    private readonly on: {
      reply?: (m: R) => void;
      restart?: () => void;
      fail?: () => void;
    },
    private readonly backlogS = BACKLOG_S,
  ) {
    this.ready = new Promise<void>((ok) => (this.#answered = ok));
    worker.w.addEventListener('message', this.#listener);
    worker.failed.catch(() => {
      this.#gone = true;
      this.#on = false;
      this.on.fail?.();
    });
    this.#init();
  }

  /** Audio sent and not yet taken in (s). */
  get behindS() {
    return (this.#sent - this.#taken) / this.rate;
  }
  /** Where the worker's stream began, from the first block (s). */
  get baseS() {
    return this.#base / this.rate;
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

  #message(m: R) {
    // any message shows the worker is there, also one of a stream left behind
    this.#waiting = null;
    if (m.session !== this.#id) return;
    if (m.type === 'ready') {
      this.#on = true;
      this.#answered();
      return;
    }
    if (m.upto !== undefined) this.#taken = m.upto;
    this.on.reply?.(m);
  }

  /** Call with every microphone block. `give`: the block's buffer goes to the worker, so this must be its last reader.
   *  `sent` comes back with the reply. */
  block(audio: Float32Array, { give = false, sent = 0 } = {}) {
    this.#seen += audio.length;
    if (this.#gone) return;
    const now = performance.now();
    if (now - this.#last > PAUSE_MS && this.#waiting !== null)
      this.#waiting = now;
    this.#last = now;
    if (this.#waiting !== null && now - this.#waiting >= SILENT_MS) {
      this.#gone = true;
      this.worker.drop();
      return;
    }
    if (!this.#on) return;
    if (this.behindS > this.backlogS) {
      this.worker.w.postMessage({ type: 'reset', session: this.#id });
      this.#init();
      this.on.restart?.();
      return;
    }
    if (!this.#sent) this.#base = this.#seen - audio.length;
    this.#sent += audio.length;
    this.#waiting ??= now;
    const out = give ? audio : audio.slice();
    this.worker.w.postMessage(
      { type: 'block', audio: out, sent, session: this.#id },
      [out.buffer],
    );
  }

  /** Listen no more and end the stream in the worker. */
  stop() {
    this.worker.w.removeEventListener('message', this.#listener);
    this.worker.w.postMessage({ type: 'reset', session: this.#id });
  }
}
