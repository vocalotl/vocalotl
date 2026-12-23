import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A worker whose script cannot be fetched (offline) fires `error` and never answers.
class DeadWorker {
  static all: DeadWorker[] = [];
  onmessage: ((e: unknown) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    DeadWorker.all.push(this);
  }
  postMessage() {
    queueMicrotask(() => this.onerror?.());
  }
  terminate() {}
}

describe('analysis client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    DeadWorker.all = [];
  });
  it('rejects instead of hanging when the worker cannot start, and tries a new worker next time', async () => {
    vi.stubGlobal('Worker', DeadWorker);
    const { checkAudio } = await import('./client');
    await expect(checkAudio(new Float32Array(10), 16000)).rejects.toThrow(
      'worker-failed',
    );
    await expect(checkAudio(new Float32Array(10), 16000)).rejects.toThrow(
      'worker-failed',
    );
    expect(DeadWorker.all.length).toBe(4); // each call is tried once more
  });
});

/** A worker the test speaks for. */
class ScriptedWorker {
  static all: ScriptedWorker[] = [];
  posted: { id: number; audio: Float32Array }[] = [];
  terminated = false;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    ScriptedWorker.all.push(this);
  }
  postMessage(m: { id: number; audio: Float32Array }) {
    this.posted.push(m);
  }
  terminate() {
    this.terminated = true;
  }
  say(data: unknown) {
    this.onmessage?.({ data });
  }
}

describe('the watchdog', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Worker', ScriptedWorker);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
    ScriptedWorker.all = [];
  });
  const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);
  const workers = () => ScriptedWorker.all;
  const audioOf = (s: number) => new Float32Array(s * 1000);
  const ask = async (s = 10) => {
    const client = await import('./client');
    const answer = vi.fn();
    const failed = vi.fn();
    void client.checkAudio(audioOf(s), 1000).then(answer, failed);
    return { client, answer, failed, id: workers()[0].posted[0].id };
  };

  it('never cuts off a download that is slow but moving', async () => {
    const { answer, failed, id } = await ask();
    await seconds(100); // the script itself
    for (let i = 0; i < 40; i++) {
      workers()[0].say({ progress: true });
      await seconds(29);
    }
    workers()[0].say({ id, started: true });
    workers()[0].say({ id, ok: true, result: 'done' });
    await seconds(1000);
    expect(answer).toHaveBeenCalledWith('done');
    expect(failed).not.toHaveBeenCalled();
    expect(workers()).toHaveLength(1);
  });

  it('a download with no bytes for 30 s: once more on a new worker, then fails', async () => {
    const { failed, answer } = await ask();
    workers()[0].say({ progress: true });
    await seconds(29);
    expect(workers()).toHaveLength(1);
    await seconds(1);
    expect(workers()).toHaveLength(2);
    expect(workers()[0].terminated).toBe(true);
    expect(workers()[1].posted).toEqual(workers()[0].posted);
    // the old one is not heard any more
    workers()[0].say({ id: workers()[0].posted[0].id, ok: true, result: 1 });
    workers()[1].say({ progress: true });
    await seconds(30);
    expect(failed).toHaveBeenCalledWith(new Error('worker-failed'));
    expect(answer).not.toHaveBeenCalled();
    await seconds(1000);
    expect(workers()).toHaveLength(2);
  });

  it.each([
    ['a short take', 10, 120],
    ['a long file', 100, 400],
  ])(
    '%s: its computation is given %i s of audio, %i s',
    async (_, s, limit) => {
      const { failed, id } = await ask(s);
      workers()[0].say({ id, started: true });
      await seconds(limit - 1);
      expect(workers()).toHaveLength(1);
      await seconds(1);
      expect(workers()).toHaveLength(2);
      expect(failed).not.toHaveBeenCalled();
    },
  );

  it('a refusal is not tried again', async () => {
    const { failed, id } = await ask();
    workers()[0].say({ id, ok: false, error: 'no' });
    await seconds(1000);
    expect(failed).toHaveBeenCalledWith(new Error('no'));
    expect(workers()).toHaveLength(1);
    expect(workers()[0].posted).toHaveLength(1);
  });

  it('the preload is resolved by the worker that replaced a stuck one', async () => {
    const client = await import('./client');
    const warm = client.warmAnalysis();
    void client.checkAudio(audioOf(1), 1000).catch(() => {});
    await seconds(120);
    workers()[1].say({ warm: true, bytes: 7 });
    await expect(warm).resolves.toBe(7);
  });
});
