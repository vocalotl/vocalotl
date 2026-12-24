// The page's side of the two live workers, with stand-ins for them: what Start waits for, a worker that fails, what is left of an
// earlier session, a breathiness worker that falls behind, and what is sent to each worker.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mic } from './capture';

interface Sent {
  type: string;
  session: number;
  audio?: Float32Array;
}

class FakeWorker {
  static all: FakeWorker[] = [];
  got: Sent[] = [];
  ended = false;
  #on = new Map<string, Set<(e: unknown) => void>>();
  readonly kind: 'pitch' | 'breath' | 'vowel';
  constructor(url: URL) {
    this.kind = url.href.includes('livebreath')
      ? 'breath'
      : url.href.includes('livevowel')
        ? 'vowel'
        : 'pitch';
    FakeWorker.all.push(this);
  }
  addEventListener(t: string, f: (e: unknown) => void) {
    (this.#on.get(t) ?? this.#on.set(t, new Set()).get(t)!).add(f);
  }
  removeEventListener(t: string, f: (e: unknown) => void) {
    this.#on.get(t)?.delete(f);
  }
  /** As a real worker: a transferred buffer is taken from the sender. */
  postMessage(m: Sent, transfer: ArrayBuffer[] = []) {
    this.got.push(structuredClone(m, { transfer }));
  }
  terminate() {
    this.ended = true;
  }
  say(data: object) {
    for (const f of [...(this.#on.get('message') ?? [])]) f({ data });
  }
  crash() {
    for (const f of [...(this.#on.get('error') ?? [])]) f({});
  }
  of(type: string) {
    return this.got.filter((m) => m.type === type);
  }
  /** The session of the latest `init`. */
  get session() {
    return this.of('init').at(-1)!.session;
  }
}

const RATE = 48000;
const reading = { value: 1, too_noisy: false, speech_s: 3 };

function fakeMic() {
  let sink: ((b: Float32Array) => void) | undefined;
  const mic = {
    rate: RATE,
    start: vi.fn((_l: unknown, onBlock: (b: Float32Array) => void) => {
      sink = onBlock;
      return { stop: () => ((sink = undefined), new Float32Array()) };
    }),
  };
  /** `s` seconds of audio in blocks of 4800 samples. */
  const push = (s: number) => {
    for (let i = 0; i < Math.round((s * RATE) / 4800); i++)
      sink!(new Float32Array(4800).fill(0.5));
  };
  return { mic: mic as unknown as Mic, started: mic.start, push };
}

const workers = (kind: FakeWorker['kind']) =>
  FakeWorker.all.filter((w) => w.kind === kind);
const pitch = () => workers('pitch').at(-1)!;
const breath = () => workers('breath').at(-1)!;
const ready = (w: FakeWorker) => w.say({ type: 'ready', session: w.session });

let client: typeof import('./liveclient');
beforeEach(async () => {
  FakeWorker.all = [];
  vi.stubGlobal('Worker', FakeWorker);
  vi.resetModules();
  client = await import('./liveclient');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function listening(m = fakeMic()) {
  const s = new client.LiveSession(m.mic, () => {});
  const started = s.start();
  ready(pitch());
  ready(breath());
  await started;
  return { s, ...m };
}

describe('what is sent to the workers', () => {
  it('gives breathiness its own copy of each block, so pitch still has the audio', async () => {
    const { push } = await listening();
    push(0.1);
    for (const w of [pitch(), breath()]) {
      const audio = w.of('block')[0].audio!;
      expect(audio).toHaveLength(4800);
      expect(audio[4799]).toBe(0.5);
    }
  });
});

describe('start', () => {
  it('waits for the pitch worker only; breathiness joins when it is ready', async () => {
    const m = fakeMic();
    const s = new client.LiveSession(m.mic, () => {});
    const started = s.start();
    ready(pitch());
    await started;
    m.push(0.1);
    expect(pitch().of('block')).toHaveLength(1);
    expect(breath().of('block')).toHaveLength(0);
    ready(breath());
    m.push(0.1);
    expect(breath().of('block')).toHaveLength(1);
  });

  it('runs without a failed breathiness worker, shows no reading, and makes a new one at the next Start', async () => {
    const { s, push } = await listening();
    const first = breath();
    first.say({ type: 'breath', reading, session: first.session, upto: 0 });
    expect(s.breath).toEqual(reading);
    first.say({ type: 'error' });
    await Promise.resolve();
    await Promise.resolve();
    expect(first.ended).toBe(true);
    expect(s.breath).toBeNull();
    push(0.1);
    expect(pitch().of('block')).toHaveLength(1);
    s.stop();
    new client.LiveSession(fakeMic().mic, () => {});
    expect(breath()).not.toBe(first);
    expect(breath().of('init')).toHaveLength(1);
  });

  it.each([
    ['throws (error event)', (w: FakeWorker) => w.crash()],
    ['cannot load its wasm', (w: FakeWorker) => w.say({ type: 'error' })],
  ])(
    'rejects when the pitch worker %s, records nothing, and the next Start gets a new one',
    async (_, fail) => {
      const m = fakeMic();
      const s = new client.LiveSession(m.mic, () => {});
      const first = pitch();
      const started = s.start();
      fail(first);
      // at once, not at the time limit
      expect(first.ended).toBe(true);
      await expect(started).rejects.toThrow('worker-failed');
      expect(m.started).not.toHaveBeenCalled();
      s.stop();
      const again = new client.LiveSession(m.mic, () => {}).start();
      expect(pitch()).not.toBe(first);
      ready(pitch());
      await again;
      expect(m.started).toHaveBeenCalledTimes(1);
    },
  );

  it('gives up on a pitch worker that never answers', async () => {
    vi.useFakeTimers();
    const m = fakeMic();
    const failed = expect(
      new client.LiveSession(m.mic, () => {}).start(),
    ).rejects.toThrow('worker-failed');
    await vi.advanceTimersByTimeAsync(client.READY_MS);
    await failed;
    expect(pitch().ended).toBe(true);
    expect(m.started).not.toHaveBeenCalled();
  });

  it('records nothing when the session was stopped while it waited', async () => {
    const m = fakeMic();
    const s = new client.LiveSession(m.mic, () => {});
    const started = s.start();
    s.stop();
    // at once: nothing is waited for
    await started;
    expect(m.started).not.toHaveBeenCalled();
  });
});

describe('an earlier session', () => {
  it('cannot give the next one its readings, frames or ready', async () => {
    const { s } = await listening();
    const old = { pitch: pitch().session, breath: breath().session };
    s.stop();
    const m = fakeMic();
    const next = new client.LiveSession(m.mic, () => {});
    const started = next.start();
    pitch().say({ type: 'ready', session: old.pitch });
    breath().say({ type: 'breath', reading, session: old.breath, upto: 0 });
    pitch().say({
      type: 'frames',
      frames: [{ i: 7, f: 100, st: 'ok' }],
      revised: [],
      sent: 0,
      session: old.pitch,
    });
    await new Promise((ok) => setTimeout(ok, 0));
    expect(m.started).not.toHaveBeenCalled();
    expect(next.breath).toBeNull();
    expect(next.frames).toEqual([]);
    ready(pitch());
    await started;
    // a second stop of the old one ends nothing
    const resets = pitch().of('reset').length;
    s.stop();
    expect(pitch().of('reset')).toHaveLength(resets);
  });
});

describe('a breathiness worker that falls behind', () => {
  it('shows no reading of old audio', async () => {
    const { s, push } = await listening();
    const w = breath();
    const say = (upto: number) =>
      w.say({ type: 'breath', reading, session: w.session, upto });
    push(0.5);
    say(0.5 * RATE);
    expect(s.breath).toEqual(reading);
    // nothing comes back while more audio goes out: the reading goes
    push(client.STALE_S + 0.1);
    expect(s.breath).toBeNull();
    // and one of audio that old is not taken
    say(0.5 * RATE);
    expect(s.breath).toBeNull();
    say(Math.round((0.5 + client.STALE_S + 0.1) * RATE));
    expect(s.breath).toEqual(reading);
  });

  it('gets a bounded queue, then a new stream that takes nothing of the old one', async () => {
    const { s, push } = await listening();
    const w = breath();
    const old = w.session;
    push(10);
    expect(w.of('block').length * 4800).toBeLessThanOrEqual(
      (client.BACKLOG_S + 0.2) * RATE,
    );
    expect(w.of('reset').map((m) => m.session)).toEqual([old]);
    expect(w.session).not.toBe(old);
    // late replies of the dropped stream
    w.say({ type: 'breath', reading, session: old, upto: 2 * RATE });
    expect(s.breath).toBeNull();
    expect(pitch().of('block')).toHaveLength(100);
    const before = w.of('block').length;
    ready(w);
    push(0.5);
    expect(w.of('block').length).toBe(before + 5);
    expect(w.of('block').at(-1)!.session).toBe(w.session);
  });
});

describe('preload', () => {
  it('waits for both workers and adds their bytes', async () => {
    const all = client.warmLive();
    let done = false;
    void all.then(() => (done = true));
    pitch().say({ type: 'loaded', bytes: 3 });
    await new Promise((ok) => setTimeout(ok, 0));
    expect(done).toBe(false);
    breath().say({ type: 'loaded', bytes: 4 });
    await expect(all).resolves.toBe(7);
  });

  it('fails when the breathiness worker does, and tries it again afterwards', async () => {
    const all = client.warmLive();
    const first = breath();
    pitch().say({ type: 'loaded', bytes: 3 });
    first.say({ type: 'error' });
    await expect(all).rejects.toThrow('worker-failed');
    client.warmUp();
    expect(breath()).not.toBe(first);
    expect(workers('pitch')).toHaveLength(1);
  });
});

const vowel = () => workers('vowel').at(-1)!;
/** Resonance is hidden; only these tests switch it on, and only here. */
const resonance = async () => {
  const { MEASURES } = await import('./livemeasures');
  MEASURES.resonance.available = true;
};

describe('resonance, while it is not available', () => {
  it('has no worker: nothing of the labeller is fetched, at preload or in a session', async () => {
    const { MEASURES } = await import('./livemeasures');
    expect(MEASURES.resonance.available).toBe(false);
    void client.warmLive();
    client.warmUp();
    const { s, push } = await listening();
    push(1);
    expect(s.vowels).toBeNull();
    expect(FakeWorker.all.map((w) => w.kind).sort()).toEqual([
      'breath',
      'pitch',
    ]);
  });
});

describe('the resonance dots, switched on', () => {
  const dot = { t: 0.5, v: 0.02 };

  it('preloads their worker', async () => {
    await resonance();
    const all = client.warmLive();
    pitch().say({ type: 'loaded', bytes: 1 });
    breath().say({ type: 'loaded', bytes: 2 });
    vowel().say({ type: 'loaded', bytes: 4 });
    await expect(all).resolves.toBe(7);
  });

  it('puts each dot on the session timeline, though the worker joined late', async () => {
    await resonance();
    const { s, push } = await listening();
    push(1);
    ready(vowel());
    push(1);
    expect(vowel().of('block')).toHaveLength(10);
    vowel().say({
      type: 'vowels',
      dots: [dot],
      session: vowel().session,
      upto: RATE,
    });
    expect(s.vowels!.dots).toEqual([{ t: 1.5, v: 0.02 }]);
    expect(s.vowels!.heardS).toBe(2);
    // the audio pitch reads is whole
    expect(pitch().of('block').at(-1)!.audio).toHaveLength(4800);
    s.stop();
    expect(vowel().of('reset')).toHaveLength(1);
    vowel().say({ type: 'vowels', dots: [dot], session: 1, upto: RATE });
    expect(s.vowels!.dots).toHaveLength(1);
  });

  it('starts a new stream when the worker falls behind, and claims to have heard nothing meanwhile', async () => {
    await resonance();
    const { s, push } = await listening();
    ready(vowel());
    const first = vowel().session;
    push(3.5);
    expect(vowel().of('reset')).toHaveLength(1);
    expect(vowel().session).not.toBe(first);
    expect(s.vowels!.heardS).toBeNull();
  });

  it('runs on without a failed worker', async () => {
    await resonance();
    const { s, push } = await listening();
    ready(vowel());
    vowel().say({ type: 'error' });
    await Promise.resolve();
    await Promise.resolve();
    push(0.5);
    expect(s.vowels!.heardS).toBeNull();
    expect(vowel().of('block')).toHaveLength(0);
    expect(pitch().of('block')).toHaveLength(5);
  });
});

describe('while listening', () => {
  it.each([
    ['throws (error event)', (w: FakeWorker) => w.crash()],
    ['says it failed', (w: FakeWorker) => w.say({ type: 'error' })],
  ])('tells the screen when the pitch worker %s', async (_, fail) => {
    const { s } = await listening();
    const gone = vi.fn();
    s.onFail(gone);
    fail(pitch());
    await Promise.resolve();
    await Promise.resolve();
    expect(gone).toHaveBeenCalledOnce();
  });

  it('says nothing of a session already stopped', async () => {
    const { s } = await listening();
    const gone = vi.fn();
    s.onFail(gone);
    s.stop();
    pitch().crash();
    await Promise.resolve();
    await Promise.resolve();
    expect(gone).not.toHaveBeenCalled();
  });
});

describe('a worker that stops answering', () => {
  beforeEach(() => void vi.useFakeTimers());
  const frames = (w: FakeWorker) =>
    w.say({
      type: 'frames',
      frames: [],
      revised: [],
      sent: 0,
      session: w.session,
    });
  /** `s` seconds of listening, a block every 0.1 s, `each` after every block. */
  const listen = async (
    push: (s: number) => void,
    s: number,
    each: () => void = () => {},
  ) => {
    for (let i = 0; i < Math.round(s * 10); i++) {
      push(0.1);
      each();
      await vi.advanceTimersByTimeAsync(100);
    }
  };
  const gone = async () => {
    const { s, push } = await listening();
    for (const w of [pitch(), breath()]) w.say({ type: 'loaded', bytes: 1 });
    const failed = vi.fn();
    s.onFail(failed);
    return { s, push, failed };
  };

  it('is given up after 5 s of unanswered blocks, and the next Start gets a new one', async () => {
    const { s, push, failed } = await gone();
    const first = pitch();
    await listen(push, 4.9);
    expect(failed).not.toHaveBeenCalled();
    await listen(push, 0.3);
    expect(failed).toHaveBeenCalledOnce();
    expect(first.ended).toBe(true);
    s.stop();
    const again = new client.LiveSession(fakeMic().mic, () => {}).start();
    expect(pitch()).not.toBe(first);
    ready(pitch());
    await again;
  });

  it('is kept while it answers', async () => {
    const { push, failed } = await gone();
    await listen(push, 30, () => frames(pitch()));
    expect(failed).not.toHaveBeenCalled();
  });

  it('is not given up for the time the page was frozen', async () => {
    const { push, failed } = await gone();
    push(0.1);
    await vi.advanceTimersByTimeAsync(60_000);
    push(3); // the blocks that waited, all at once
    frames(pitch());
    await listen(push, 3, () => frames(pitch()));
    expect(failed).not.toHaveBeenCalled();
  });

  it('breathiness: dropped alone, pitch goes on', async () => {
    const { push, failed } = await gone();
    const first = breath();
    await listen(push, 6, () => frames(pitch()));
    expect(first.ended).toBe(true);
    expect(pitch().ended).toBe(false);
    expect(failed).not.toHaveBeenCalled();
  });

  it('a loaded worker that never says ready is not used again', async () => {
    client.warmUp();
    const first = pitch();
    first.say({ type: 'loaded', bytes: 1 });
    const started = expect(
      new client.LiveSession(fakeMic().mic, () => {}).start(),
    ).rejects.toThrow('worker-failed');
    await vi.advanceTimersByTimeAsync(client.READY_MS);
    await started;
    expect(first.ended).toBe(true);
  });
});
