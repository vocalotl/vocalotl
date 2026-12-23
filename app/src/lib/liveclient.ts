// Main-thread side of live pitch: sends microphone blocks to the pitch worker (and a copy to the breathiness worker), keeps the frames of the last seconds and the
// readings the screen shows. Nothing is stored; the worker holds about two seconds of audio and drops it as it goes.
// Breathiness is optional: only the pitch worker is needed to start, and a breathiness worker that fails gives no reading and is
// made anew at the next Start.
import type { Mic, Recorder } from './capture';
import { DotStream } from './dotstream';
import type { BreathReading } from './dsp';
import { Classifier, HOP_S, type Frame } from './livepitch';
import { MEASURES } from './livemeasures';
import { BACKLOG_S, LiveStream } from './livestream';

export { BACKLOG_S };

/** A worker that has not loaded, or answered a session, within this is given up (ms). */
export const READY_MS = 20_000;
/** A breathiness reading of audio this much older than the newest sent is not shown (s). */
export const STALE_S = 1;

interface Live {
  w: Worker;
  /** The bytes it fetched, once its WASM is in. */
  loaded: Promise<number>;
  /** Rejects if it fails: it cannot load, it throws, or it does not load in time. It is then ended and the next use makes a new one. */
  failed: Promise<never>;
  /** End it as a failed one. */
  drop(): void;
}

/** One cached worker of a kind: made on first use, kept while it works, never cached once it has failed. */
function keeper(make: () => Worker) {
  let live: Live | null = null;
  return (): Live => {
    if (live) return live;
    const w = make();
    let loaded!: (bytes: number) => void;
    let fail!: (e: Error) => void;
    const failed = new Promise<never>((_, no) => (fail = no));
    const drop = () => {
      clearTimeout(timer);
      if (live === entry) live = null;
      w.terminate();
      fail(new Error('worker-failed'));
    };
    const entry: Live = {
      w,
      drop,
      loaded: Promise.race([
        new Promise<number>((ok) => (loaded = ok)),
        failed,
      ]),
      failed,
    };
    failed.catch(() => {});
    entry.loaded.catch(() => {});
    const timer = setTimeout(drop, READY_MS);
    w.addEventListener('error', drop);
    w.addEventListener('messageerror', drop);
    w.addEventListener('message', (e: MessageEvent) => {
      const m = e.data as { type?: string; bytes?: number };
      if (m.type === 'error') drop();
      if (m.type === 'loaded') {
        clearTimeout(timer);
        loaded(m.bytes ?? 0);
      }
    });
    return (live = entry);
  };
}

const pitchWorker = keeper(
  () =>
    new Worker(new URL('./livepitch.worker.ts', import.meta.url), {
      type: 'module',
    }),
);
const breathKept = keeper(
  () =>
    new Worker(new URL('./livebreath.worker.ts', import.meta.url), {
      type: 'module',
    }),
);
/** The live breathiness worker (its own, so that a reading never delays the pitch display), when breathiness is available. */
const breathWorker = (): Live | null =>
  MEASURES.breathiness.available ? breathKept() : null;
const vowelKept = keeper(
  () =>
    new Worker(new URL('./livevowel.worker.ts', import.meta.url), {
      type: 'module',
    }),
);
/** The worker of the resonance dots, when resonance is available: nothing of it is fetched otherwise. */
const vowelWorker = (): Live | null =>
  MEASURES.resonance.available ? vowelKept() : null;

/** Create the live workers, which starts loading the dsp WASM at once. They stay (each holds only the dsp, about 0.4 MB) so the next visit needs no network offline. */
export function warmUp() {
  breathWorker();
  vowelWorker();
  pitchWorker();
}
/** Start the workers and resolve with the bytes they fetched; rejects if either fails. */
export async function warmLive(): Promise<number> {
  const bytes = await Promise.all([
    pitchWorker().loaded,
    breathWorker()?.loaded ?? 0,
    vowelWorker()?.loaded ?? 0,
  ]);
  return bytes[0] + bytes[1] + bytes[2];
}

type Frames = {
  type: 'frames';
  frames: Frame[];
  revised: Frame[];
  sent: number;
  session: number;
};
type Breath = {
  type: 'breath';
  reading: BreathReading | null;
  session: number;
  upto: number;
};

export class LiveSession {
  /** All frames of this session, the newest last (trimmed to `keepS`). */
  frames: Frame[] = [];
  /** Frame number of frames[0]. */
  first = 0;
  /** The latest live breathiness reading (null before the first, when it lags and when its worker failed). */
  breath: BreathReading | null = null;
  /** Latency samples (ms) of the session, for the e2e measurement. */
  latencies: number[] = [];
  readonly #pitch: Live;
  readonly #pitchStream: LiveStream<Frames>;
  readonly #breath: LiveStream<Breath> | null;
  /** The resonance dots of this session; null while resonance is not available. */
  readonly vowels: DotStream | null;
  #rec: Recorder | null = null;
  #stopped = false;
  /** Ends the wait for the pitch worker: nothing will answer a stopped session. */
  #abort: () => void = () => {};
  #ready: Promise<void>;
  constructor(
    private readonly mic: Mic,
    private readonly onChange: () => void,
    private readonly keepS = 40,
    private readonly onBlock?: (block: Float32Array) => void,
  ) {
    this.#pitch = pitchWorker();
    const breath = breathWorker();
    const vowels = vowelWorker();
    this.vowels = vowels && new DotStream(vowels, mic.rate, onChange, keepS);
    this.#breath =
      breath &&
      new LiveStream<Breath>(breath, mic.rate, {
        reply: (m) => {
          if (m.type !== 'breath') return;
          this.#show(this.#breath!.behindS > STALE_S ? null : m.reading);
        },
        restart: () => this.#show(null),
        fail: () => this.#show(null),
      });
    this.#pitchStream = new LiveStream<Frames>(
      this.#pitch,
      mic.rate,
      {
        reply: (m) => {
          if (m.type !== 'frames') return;
          this.#apply(m.frames, m.revised);
          const end = performance.now();
          this.latencies.push(end - m.sent);
          if (this.latencies.length > 400) this.latencies.shift();
          // readable from tests and devtools: performance.getEntriesByName('vl-live-latency')
          performance.measure('vl-live-latency', { start: m.sent, end });
          this.onChange();
        },
      },
      // its replies do not count what it took in: no new stream
      Infinity,
    );
    let timer: ReturnType<typeof setTimeout>;
    const answer = new Promise<void>((ok, no) => {
      this.#abort = ok;
      timer = setTimeout(() => {
        this.#pitch.drop();
        no(new Error('worker-failed'));
      }, READY_MS);
      void this.#pitchStream.ready.then(ok);
    });
    this.#ready = Promise.race([answer, this.#pitch.failed]).finally(() =>
      clearTimeout(timer),
    );
    this.#ready.catch(() => {});
  }

  #show(reading: BreathReading | null) {
    if (this.#stopped || (reading === null && this.breath === null)) return;
    this.breath = reading;
    this.onChange();
  }

  /** New frames, and earlier ones that changed (only the start of a voiced run, filled in from a gap once the run is long enough). */
  #apply(add: Frame[], revised: Frame[]) {
    for (const r of revised) {
      const k = r.i - this.first;
      if (k >= 0 && k < this.frames.length) this.frames[k] = r;
    }
    this.frames.push(...add);
    const maxN = Math.round(this.keepS / HOP_S);
    if (this.frames.length > maxN) {
      this.frames.splice(0, this.frames.length - maxN);
    }
    this.first = this.frames[0]?.i ?? 0;
  }

  /** Calls `then` if the pitch worker fails while this session is in use. */
  onFail(then: () => void) {
    this.#pitch.failed.catch(() => {
      if (!this.#stopped) then();
    });
  }

  /** Start listening, once the pitch worker is ready (breathiness joins when its own worker is). Rejects if the pitch worker
   *  fails; does nothing if the session was stopped meanwhile. */
  async start(onLevel?: (rms: number, clipped: number, n: number) => void) {
    await this.#ready;
    if (this.#stopped) return;
    performance.clearMeasures('vl-live-latency');
    this.#rec = this.mic.start(
      onLevel,
      (audio) => {
        this.onBlock?.(audio);
        // before the pitch stream, which takes the block's buffer away
        if (this.#breath) {
          this.#breath.block(audio);
          if (this.#breath.behindS > STALE_S) this.#show(null);
        }
        this.vowels?.block(audio);
        this.#pitchStream.block(audio, {
          give: true,
          sent: performance.now(),
        });
      },
      false,
    );
  }

  /** Stop listening and end the session in the workers. */
  stop() {
    if (this.#stopped) return;
    this.#stopped = true;
    this.#abort();
    this.#rec?.stop();
    this.#rec = null;
    this.#pitchStream.stop();
    this.#breath?.stop();
    this.vowels?.stop();
  }
}

/** The classifier is exported so a screen can classify frames of a replay the same way. */
export { Classifier };
