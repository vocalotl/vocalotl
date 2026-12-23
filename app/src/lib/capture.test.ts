import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openMic } from './capture';
import { listMics, rememberMic, savedMic } from './micpref';

function stubAudio(
  getUserMedia: (c: MediaStreamConstraints) => Promise<unknown>,
  devices: Partial<MediaDeviceInfo>[] = [],
) {
  const track = {
    label: 'Mic',
    getSettings: () => ({ deviceId: 'dev-b' }),
    stop() {},
  };
  const stream = {
    getAudioTracks: () => [track],
    getTracks: () => [track],
  } as unknown as MediaStream;
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getSupportedConstraints: () => ({}),
      getUserMedia: (c: MediaStreamConstraints) =>
        getUserMedia(c).then(() => stream),
      enumerateDevices: async () => devices,
    },
  });
  class Ctx {
    sampleRate = 48000;
    audioWorklet = { addModule: async () => {} };
    resume = async () => {};
    close = async () => {};
    createMediaStreamSource = () => ({ connect() {} });
  }
  vi.stubGlobal('AudioContext', Ctx);
  vi.stubGlobal(
    'AudioWorkletNode',
    class {
      port = {};
      disconnect() {}
    },
  );
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('microphone choice', () => {
  it('asks for the chosen device exactly', async () => {
    const seen: MediaStreamConstraints[] = [];
    stubAudio(async (c) => void seen.push(c));
    await openMic('dev-b');
    expect(seen).toHaveLength(1);
    expect(seen[0].audio).toMatchObject({ deviceId: { exact: 'dev-b' } });
  });

  it('falls back to the default device when the saved one is gone', async () => {
    const seen: MediaStreamConstraints[] = [];
    stubAudio(async (c) => {
      seen.push(c);
      if ((c.audio as MediaTrackConstraints).deviceId)
        throw new DOMException('gone', 'OverconstrainedError');
    });
    rememberMic('dev-old');
    let fell = 0;
    await openMic('dev-old', () => {
      fell++;
      rememberMic(undefined);
    });
    expect(fell).toBe(1);
    expect(seen).toHaveLength(2);
    expect((seen[1].audio as MediaTrackConstraints).deviceId).toBeUndefined();
    expect(savedMic()).toBeUndefined();
  });

  it('does not hide a refused permission behind the fallback', async () => {
    stubAudio(async () => {
      throw new DOMException('no', 'NotAllowedError');
    });
    await expect(openMic('dev-b')).rejects.toThrow();
  });

  it('remembers the choice and lists inputs without the alias entries', async () => {
    rememberMic('dev-b');
    expect(savedMic()).toBe('dev-b');
    stubAudio(async () => {}, [
      {
        kind: 'audioinput',
        deviceId: 'default',
        label: 'Default - Earbuds',
        groupId: 'g1',
      },
      {
        kind: 'audioinput',
        deviceId: 'dev-a',
        label: 'Earbuds',
        groupId: 'g1',
      },
      {
        kind: 'audioinput',
        deviceId: 'communications',
        label: 'Communications',
        groupId: 'g1',
      },
      { kind: 'audioinput', deviceId: 'dev-b', label: '', groupId: 'g2' },
      { kind: 'audiooutput', deviceId: 'out', label: 'Speakers' },
    ]);
    expect(await listMics()).toEqual([
      { id: 'default', label: 'Default - Earbuds' },
      { id: 'dev-b', label: 'Microphone 2' },
    ]);
  });
});

interface Fail {
  addModule?: () => Promise<void>;
  resume?: () => Promise<void>;
  context?: () => void;
  node?: () => void;
  source?: () => void;
  gum?: () => Promise<void>;
}

/** A microphone and audio contexts that record what is left open. `fail` can be changed between calls. */
function rig(fail: Fail = {}) {
  const tracks: { live: boolean }[] = [];
  const contexts: { resumed: boolean; closed: boolean }[] = [];
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getSupportedConstraints: () => ({}),
      getUserMedia: async () => {
        await fail.gum?.();
        const track = {
          live: true,
          label: 'Mic',
          getSettings: () => ({ deviceId: 'a' }),
          addEventListener() {},
          stop() {
            this.live = false;
          },
        };
        tracks.push(track);
        return { getAudioTracks: () => [track], getTracks: () => [track] };
      },
    },
  });
  vi.stubGlobal(
    'AudioContext',
    class {
      closed = false;
      resumed = false;
      sampleRate = 48000;
      constructor() {
        fail.context?.();
        contexts.push(this);
      }
      audioWorklet = { addModule: async () => fail.addModule?.() };
      resume = async () => {
        this.resumed = true;
        await fail.resume?.();
      };
      close = async () => void (this.closed = true);
      createMediaStreamSource = () => {
        fail.source?.();
        return { connect() {} };
      };
    },
  );
  vi.stubGlobal(
    'AudioWorkletNode',
    class {
      port = {};
      constructor() {
        fail.node?.();
      }
      disconnect() {}
    },
  );
  return {
    fail,
    tracks,
    live: () => tracks.filter((t) => t.live).length,
    /** Contexts taken for a start (the spare for the next one is never resumed) and not closed. */
    open: () => contexts.filter((c) => c.resumed && !c.closed).length,
    /** All contexts not closed, the spare included. */
    unclosed: () => contexts.filter((c) => !c.closed).length,
  };
}

const boom = () => {
  throw new Error('boom');
};
const refuse = async () => boom();
const hang = () => new Promise<void>(() => {});

describe('a start that fails after the microphone opened', () => {
  let capture: typeof import('./capture');
  beforeEach(async () => {
    vi.resetModules();
    capture = await import('./capture');
  });

  it.each<[string, Fail]>([
    ['the worklet does not load', { addModule: refuse }],
    ['the context cannot resume', { resume: refuse }],
    ['the worklet node cannot be made', { node: boom }],
    ['the stream cannot be connected', { source: boom }],
  ])('stops the track and closes the context when %s', async (_, fail) => {
    const r = rig(fail);
    await expect(capture.openMic()).rejects.toThrow('boom');
    expect(r.tracks).toHaveLength(1);
    expect(r.live()).toBe(0);
    expect(r.open()).toBe(0);
  });

  it('stops the track when the context to replace a broken spare cannot be made', async () => {
    const r = rig({ addModule: refuse });
    const spare = capture.prepareRecorder();
    r.fail.context = boom; // the spare is made already
    const opening = capture.openMic();
    await expect(opening).rejects.toThrow('boom');
    await spare;
    expect(r.live()).toBe(0);
    expect(r.open()).toBe(0);
  });

  it('works at the next start, once the cause is gone', async () => {
    const r = rig({ addModule: refuse });
    await expect(capture.openMic()).rejects.toThrow();
    delete r.fail.addModule;
    const mic = await capture.openMic();
    expect(r.live()).toBe(1);
    mic.close();
    expect(r.live()).toBe(0);
  });

  it.each<[string, Fail]>([
    ['the context resumes', { resume: hang }],
    ['the worklet loads', { addModule: hang }],
  ])('releases at once when abandoned while %s', async (_, fail) => {
    const r = rig(fail);
    const a = new AbortController();
    const opening = capture.openMic(undefined, undefined, undefined, a.signal);
    await vi.waitFor(() => expect(r.live()).toBe(1));
    a.abort();
    await expect(opening).rejects.toThrow();
    expect(r.live()).toBe(0);
    expect(r.open()).toBe(0);
  });

  it('releases at once when abandoned while the spare still loads', async () => {
    const r = rig({ addModule: hang });
    void capture.prepareRecorder();
    const a = new AbortController();
    const opening = capture.openMic(undefined, undefined, undefined, a.signal);
    await vi.waitFor(() => expect(r.live()).toBe(1));
    a.abort();
    await expect(opening).rejects.toThrow();
    expect(r.live()).toBe(0);
    expect(r.open()).toBe(0);
  });

  it('stops a microphone granted after the start was abandoned', async () => {
    let grant!: () => void;
    const r = rig({ gum: () => new Promise<void>((ok) => (grant = ok)) });
    const a = new AbortController();
    const opening = capture.openMic(undefined, undefined, undefined, a.signal);
    a.abort();
    grant();
    await expect(opening).rejects.toThrow();
    expect(r.tracks).toHaveLength(1);
    expect(r.live()).toBe(0);
    expect(r.open()).toBe(0);
  });

  it('closes a spare that could not load', async () => {
    const r = rig({ addModule: refuse });
    await expect(capture.prepareRecorder()).resolves.toBe(false);
    expect(r.unclosed()).toBe(0);
  });

  it('closes a spare that could not load when a start already took it', async () => {
    let fail!: (e: Error) => void;
    const r = rig({
      addModule: () => new Promise<void>((_, no) => (fail = no)),
    });
    void capture.prepareRecorder();
    const opening = capture.openMic();
    await vi.waitFor(() => expect(r.live()).toBe(1));
    delete r.fail.addModule;
    fail(new Error('x'));
    const mic = await opening;
    mic.close();
    // only the spare for the next start is left
    expect(r.unclosed()).toBe(1);
  });

  it('closes a loaded spare that would not resume, and makes another context', async () => {
    let first = true;
    const r = rig({
      resume: async () => {
        if (!first) return;
        first = false;
        boom();
      },
    });
    await capture.prepareRecorder();
    const mic = await capture.openMic();
    mic.close();
    // only the spare for the next start is left
    expect(r.unclosed()).toBe(1);
  });

  it.each([
    ['the first', [0, 1]],
    ['the second', [1, 0]],
  ])(
    'a second start while the first waits, %s answered first: one spare is left open, nothing else',
    async (_, order) => {
      const grants: (() => void)[] = [];
      const r = rig({
        gum: () => new Promise<void>((ok) => grants.push(ok)),
      });
      await capture.prepareRecorder();
      const abandoned = new AbortController();
      const one = capture.openMic(
        undefined,
        undefined,
        undefined,
        abandoned.signal,
      );
      const two = capture.openMic();
      one.catch(() => {});
      abandoned.abort();
      for (const i of order) {
        grants[i]();
        await (i ? two : one.catch(() => {}));
      }
      (await two).close();
      expect(r.live()).toBe(0);
      expect(r.unclosed()).toBe(1);
    },
  );

  it('abandoned, then told the chosen device is gone: asks no more and keeps the choice', async () => {
    let refuseDevice!: () => void;
    let asked = 0;
    rig({
      gum: () => {
        asked++;
        return new Promise<void>((_, no) => {
          refuseDevice = () => no(new DOMException('gone', 'NotFoundError'));
        });
      },
    });
    const a = new AbortController();
    const forget = vi.fn();
    const opening = capture.openMic('dev-a', forget, undefined, a.signal);
    a.abort();
    refuseDevice();
    await expect(opening).rejects.toThrow('gone');
    expect(asked).toBe(1);
    expect(forget).not.toHaveBeenCalled();
  });

  it('a browser that refuses another context: no spare, and no error of its own', async () => {
    rig({ context: boom });
    await expect(capture.prepareRecorder()).resolves.toBe(false);
  });

  it('a failed start prepares the next one, which then needs no network', async () => {
    const r = rig({ resume: refuse });
    await expect(capture.openMic()).rejects.toThrow('boom');
    await vi.waitFor(() => expect(r.unclosed()).toBe(1));
    delete r.fail.resume;
    r.fail.addModule = refuse; // offline
    const mic = await capture.openMic();
    expect(r.live()).toBe(1);
    mic.close();
  });

  it('tells a listener added late that the input already ended', async () => {
    const r = rig();
    const mic = await capture.openMic();
    Object.assign(r.tracks[0], { readyState: 'ended' });
    const ended = vi.fn();
    mic.onEnded(ended);
    await Promise.resolve();
    expect(ended).toHaveBeenCalledOnce();
  });
});
