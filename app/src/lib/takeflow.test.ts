import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze, analyzeFile, checkAudio } from './client';
import { decodeFile } from './audio';
import { openMic, type Mic } from './capture';
import { saveTake } from './destination';
import type { CheckReport } from './dsp';
import { justSaved } from './sessionsStore.svelte';
import { reloadSettings, updateSettings } from './settingsStore.svelte';
import { parseHash, router, startRouter, sessionHash } from './router.svelte';
import { memoryAudio } from './storage';
import {
  isFocusStep,
  MIC_HELD_MS,
  stepperOf,
  TakeFlow,
} from './takeflow.svelte';
import { mkSession } from './testkit';
import { MIC_BLOCKED, MIC_IN_USE, MIC_LOST } from './errors';

vi.mock('./capture', async (real) => ({
  ...(await real<typeof import('./capture')>()),
  openMic: vi.fn(),
}));
vi.mock('./client', () => ({
  analyze: vi.fn(),
  analyzeFile: vi.fn(),
  checkAudio: vi.fn(),
  resample16k: vi.fn(async (a: Float32Array) => a),
}));
vi.mock('./audio', () => ({ decodeFile: vi.fn() }));
vi.mock('./destination', () => ({ saveTake: vi.fn() }));

const result = mkSession('x', '2026-12-01T10:00:00Z').result;
const saved = {
  progressSaved: true,
  recordingSaved: true,
  recordingOnly: false,
  recordingFailed: false,
};
const report = (findings: unknown[] = []) =>
  ({ findings }) as unknown as CheckReport;
const mic = (id = 'a', settings: MediaTrackSettings = {}) => {
  const stop = vi.fn(() => new Float32Array(1600));
  return {
    rate: 16000,
    label: `Mic ${id}`,
    settings: { deviceId: id, ...settings },
    start: vi.fn(() => ({ stop })),
    onEnded: vi.fn(),
    close: vi.fn(),
    stop,
  } satisfies Mic & { stop: unknown };
};
const chosen = (f?: File) =>
  ({ target: { files: f ? [f] : [], value: 'x' } }) as unknown as Event;

let flow: TakeFlow;
let first: ReturnType<typeof mic>;
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  location.hash = '';
  updateSettings({ introduced: true });
  first = mic();
  vi.mocked(openMic).mockResolvedValue(first);
  vi.mocked(checkAudio).mockResolvedValue(report());
  vi.mocked(analyze).mockResolvedValue({ fatal: null, result });
  vi.mocked(saveTake).mockResolvedValue(saved);
  flow = new TakeFlow('1.0');
});
afterEach(() => {
  flow.dispose();
  justSaved.id = null;
  justSaved.unseen = false;
  memoryAudio.clear();
  vi.useRealTimers();
  vi.clearAllMocks();
});
const checkDone = async () => {
  await flow.startMic();
  await vi.advanceTimersByTimeAsync(10_000);
};

describe('steps', () => {
  it('home, analysis and results are not focus steps', () => {
    expect((['start', 'analyzing', 'results'] as const).some(isFocusStep)).toBe(
      false,
    );
    expect(isFocusStep('recording')).toBe(true);
  });
  it('the stepper has Before you start only for the first recording', () => {
    expect(stepperOf('first-use').steps[0]).toBe('Before you start');
    expect(stepperOf('checking').current).toBe(0);
    expect(stepperOf('recording').current).toBe(1);
    expect(stepperOf('not-saved').current).toBe(2);
  });
  it('a session address is escaped', () => {
    expect(sessionHash('a/b')).toBe('#/session/a%2Fb');
  });
});

describe('a microphone take', () => {
  it('goes through check and reading to the saved session, and closes the microphone', async () => {
    await flow.startMic();
    expect(flow.step).toBe('checking');
    expect(flow.micLabel).toBe('Mic a');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(flow.step).toBe('check-result');
    expect(flow.blocked).toBe(false);
    flow.toPassage();
    flow.startReading();
    await vi.advanceTimersByTimeAsync(3000);
    expect(flow.step).toBe('recording');
    expect(flow.elapsed).toBeGreaterThan(2.5);
    await flow.stopReading();
    const s = vi.mocked(saveTake).mock.calls[0][1];
    expect(s).toMatchObject({
      source: 'microphone',
      device: { label: 'Mic a' },
    });
    expect(s.sessionCheck).toBeDefined();
    expect(justSaved.id).toBe(s.id);
    expect(flow.statusOf(s.id)).toBe('both');
    expect(location.hash).toBe(sessionHash(s.id));
    expect(flow.step).toBe('start');
    expect(first.close).toHaveBeenCalledOnce();
  });
  it('first asks for the storage choices, then goes on by itself', async () => {
    updateSettings({ introduced: false });
    await flow.startMic();
    expect(flow.step).toBe('first-use');
    expect(openMic).not.toHaveBeenCalled();
    await flow.firstUseDone();
    expect(flow.step).toBe('checking');
  });
  it('a microphone that passed is not checked again; another one is', async () => {
    await checkDone();
    flow.reset();
    await flow.startMic();
    expect(flow.step).toBe('passage');
    vi.mocked(openMic).mockResolvedValue(mic('b'));
    await flow.pickMic('b');
    expect(flow.step).toBe('checking');
  });
  it('a switch of microphone that fails says why, until the person acts or a switch succeeds', async () => {
    await checkDone();
    vi.mocked(openMic).mockRejectedValue(
      Object.assign(new Error('busy'), { name: 'NotReadableError' }), // jsdom's DOMException is no Error
    );
    await flow.pickMic('b');
    expect(flow.step).toBe('start');
    expect(flow.error).toEqual(MIC_IN_USE);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(flow.error).not.toBeNull();
    vi.mocked(openMic).mockResolvedValue(mic('b'));
    await flow.pickMic('b');
    expect(flow.error).toBeNull();
  });
  it('a skipped check is not kept and not remembered', async () => {
    await flow.startMic();
    flow.skipCheck();
    expect(flow.step).toBe('passage');
    expect(flow.check).toBeNull();
    flow.reset();
    await flow.startMic();
    expect(flow.step).toBe('checking');
  });
  it('no microphone: stays where it was and says why', async () => {
    vi.mocked(openMic).mockRejectedValue(
      new DOMException('no', 'NotAllowedError'),
    );
    await flow.startMic();
    expect(flow.step).toBe('start');
    expect(flow.error).not.toBeNull();
  });
  it('a take that fails a hard check is never stored; Try again keeps the microphone', async () => {
    const fatal = { reason: 'speech' } as never;
    vi.mocked(analyze).mockResolvedValue({ fatal });
    await checkDone();
    flow.startReading();
    await flow.stopReading();
    expect(flow.step).toBe('not-saved');
    expect(saveTake).not.toHaveBeenCalled();
    flow.retake();
    expect(flow.step).toBe('passage');
    expect(first.close).not.toHaveBeenCalled();
  });
  it('a failed analysis goes back to the text with the clock at zero', async () => {
    vi.mocked(analyze).mockRejectedValue(new Error('x'));
    await checkDone();
    flow.startReading();
    await vi.advanceTimersByTimeAsync(2000);
    await flow.stopReading();
    expect(flow.step).toBe('passage');
    expect(flow.elapsed).toBe(0);
    expect(flow.error).not.toBeNull();
  });
  it('Start over drops the take without an analysis', async () => {
    await checkDone();
    flow.startReading();
    flow.restartReading();
    expect(flow.step).toBe('passage');
    expect(analyze).not.toHaveBeenCalled();
  });
  it('Record stops a recording that runs, and does not restart a check', async () => {
    await flow.startMic();
    flow.record();
    expect(openMic).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(10_000);
    flow.startReading();
    await vi.advanceTimersByTimeAsync(500);
    flow.record();
    await vi.waitFor(() => expect(analyze).toHaveBeenCalledOnce());
  });
});

describe('a start that fails or is abandoned', () => {
  /** The next microphone waits until it is granted. */
  const pending = () => {
    let grant!: (m: Mic) => void;
    vi.mocked(openMic).mockImplementationOnce(
      () => new Promise((ok) => (grant = ok)),
    );
    return (m: Mic) => grant(m);
  };
  const abandons: [string, () => void][] = [
    ['reset', () => flow.reset()],
    ['the Home route is left', () => flow.leaveHome()],
    ['the app closes', () => flow.dispose()],
    ['a file is chosen', () => void flow.chooseFile(chosen(new File([], 'a')))],
  ];
  it.each(abandons)('%s while the microphone opens', async (_, abandon) => {
    vi.mocked(decodeFile).mockRejectedValue(new Error('x'));
    const grant = pending();
    const started = flow.startMic();
    abandon();
    grant(first);
    await started;
    expect(first.close).toHaveBeenCalledOnce();
    expect(first.start).not.toHaveBeenCalled();
    expect(flow.step).toBe('start');
  });

  it('reset while the inputs are listed: no check starts, also for a checked microphone', async () => {
    await checkDone();
    flow.reset();
    const again = mic();
    vi.mocked(openMic).mockResolvedValue(again);
    const started = flow.startMic();
    await Promise.resolve();
    await Promise.resolve();
    flow.reset();
    await started;
    expect(again.close).toHaveBeenCalledOnce();
    expect(flow.step).toBe('start');
  });

  it('Record pressed twice keeps one microphone', async () => {
    const one = pending();
    const starts = [flow.startMic(), flow.startMic()];
    const a = mic('a');
    one(a);
    await Promise.all(starts);
    expect(openMic).toHaveBeenCalledOnce();
    expect(a.close).not.toHaveBeenCalled();
    expect(a.start).toHaveBeenCalledOnce();
  });

  it('reset while another microphone opens', async () => {
    await checkDone();
    const grant = pending();
    const picked = flow.pickMic('b');
    flow.reset();
    const b = mic('b');
    grant(b);
    await picked;
    expect(b.close).toHaveBeenCalledOnce();
    expect(flow.step).toBe('start');
  });

  it('a sound check that fails closes the microphone', async () => {
    vi.mocked(checkAudio).mockRejectedValue(new Error('worker-failed'));
    await checkDone();
    expect(first.close).toHaveBeenCalledOnce();
    expect(flow.step).toBe('start');
    expect(flow.error).not.toBeNull();
  });

  it('a sound check answered after the take was left changes nothing', async () => {
    let answer!: (r: CheckReport) => void;
    vi.mocked(checkAudio).mockReturnValue(new Promise((ok) => (answer = ok)));
    await checkDone();
    flow.reset();
    answer(report());
    await vi.advanceTimersByTimeAsync(0);
    expect(first.close).toHaveBeenCalledOnce();
    expect(flow.step).toBe('start');
  });
});

/** Report that the input of a mock microphone is gone, as the browser does for an unplugged one. */
const unplug = (m: ReturnType<typeof mic>) => {
  for (const [cb] of vi.mocked(m.onEnded).mock.calls) cb();
};
const toReading = async () => {
  await checkDone();
  flow.toPassage();
  flow.startReading();
  await vi.advanceTimersByTimeAsync(2000);
};
const takes: [string, () => Promise<unknown>][] = [
  ['the sound check', () => flow.startMic()],
  ['the check result', checkDone],
  [
    'the passage',
    async () => {
      await flow.startMic();
      flow.skipCheck();
    },
  ],
  ['the recording', toReading],
  [
    'a take that was not saved',
    async () => {
      vi.mocked(analyze).mockResolvedValue({
        fatal: { reason: 'speech' } as never,
      });
      await toReading();
      await flow.stopReading();
    },
  ],
];
/** An analysis that waits until it is answered. */
const slowAnalysis = () => {
  let answer!: () => void;
  let fail!: () => void;
  vi.mocked(analyze).mockReturnValue(
    new Promise((ok, no) => {
      answer = () => ok({ fatal: null, result });
      fail = () => no(new Error('x'));
    }),
  );
  return { answer: () => answer(), fail: () => fail() };
};

/** Every take that shows no Stop on other pages. */
const unseen = takes.filter(([name]) => name !== 'the recording');
const left = (hash = '#/progress') => {
  location.hash = hash;
  router.route = parseHash(hash);
};

describe('leaving Home during a take', () => {
  afterEach(() => left('#/'));

  it.each(unseen)('in %s: releases the microphone', async (_, reach) => {
    await reach();
    left();
    flow.leaveHome();
    expect(first.close).toHaveBeenCalledOnce();
    expect(flow.step).toBe('start');
    expect(flow.elapsed).toBe(0);
    expect(location.hash).toBe('#/progress');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(flow.step).toBe('start');
    // the clock and the recorder stopped with it
    expect(flow.elapsed).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(saveTake).not.toHaveBeenCalled();
  });

  it('while recording: the take goes on, and Record stops and saves it from there', async () => {
    await toReading();
    left();
    flow.leaveHome();
    await vi.advanceTimersByTimeAsync(3000);
    expect(flow.step).toBe('recording');
    expect(flow.elapsed).toBeGreaterThan(4);
    expect(first.close).not.toHaveBeenCalled();
    flow.record();
    await vi.waitFor(() => expect(saveTake).toHaveBeenCalledOnce());
    expect(first.close).toHaveBeenCalledOnce();
    expect(first.stop).toHaveBeenCalled();
  });

  it.each<[string, () => void]>([
    [
      'fails a hard check',
      () =>
        vi.mocked(analyze).mockResolvedValue({
          fatal: { reason: 'speech' } as never,
        }),
    ],
    [
      'cannot be analysed',
      () => vi.mocked(analyze).mockRejectedValue(new Error('x')),
    ],
  ])(
    'stopped from another page, a take that %s keeps no microphone',
    async (_, broken) => {
      broken();
      await toReading();
      left();
      await flow.stopReading();
      expect(first.close).toHaveBeenCalledOnce();
      expect(saveTake).not.toHaveBeenCalled();
    },
  );

  it.each(takes)(
    'a page put away in %s: releases the microphone',
    async (_, reach) => {
      await reach();
      flow.release();
      expect(first.close).toHaveBeenCalledOnce();
      expect(flow.step).toBe('start');
    },
  );

  it('the brand button goes back to a running take', async () => {
    await toReading();
    left();
    flow.home();
    expect(location.hash).toBe('#/');
    expect(flow.step).toBe('recording');
    expect(first.close).not.toHaveBeenCalled();
  });

  it('during the analysis: the finished take is still saved, from the microphone', async () => {
    const analysis = slowAnalysis();
    await toReading();
    const stopped = flow.stopReading();
    flow.leaveHome();
    expect(first.close).toHaveBeenCalledOnce();
    analysis.answer();
    await stopped;
    expect(vi.mocked(saveTake).mock.calls[0][1]).toMatchObject({
      source: 'microphone',
      device: { label: 'Mic a' },
    });
  });

  it('from Before you start keeps that step', async () => {
    updateSettings({ introduced: false });
    await flow.startMic();
    flow.leaveHome();
    expect(flow.step).toBe('first-use');
  });
});

describe('a microphone that goes away', () => {
  it.each(takes)(
    'in %s: the take is dropped and the loss is said',
    async (_, reach) => {
      await reach();
      unplug(first);
      expect(first.close).toHaveBeenCalledOnce();
      expect(flow.step).toBe('start');
      expect(flow.error).toBe(MIC_LOST);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(flow.step).toBe('start');
      expect(saveTake).not.toHaveBeenCalled();
    },
  );

  it('while the recording is on another page: ends it there, without going Home', async () => {
    await toReading();
    location.hash = '#/progress';
    unplug(first);
    expect(first.close).toHaveBeenCalledOnce();
    expect(flow.step).toBe('start');
    expect(flow.error).not.toBeNull();
    expect(location.hash).toBe('#/progress');
    expect(saveTake).not.toHaveBeenCalled();
  });

  it('during the analysis of a finished take: released, and the take is saved', async () => {
    const analysis = slowAnalysis();
    await toReading();
    const stopped = flow.stopReading();
    unplug(first);
    expect(first.close).toHaveBeenCalledOnce();
    analysis.answer();
    await stopped;
    expect(vi.mocked(saveTake).mock.calls[0][1]).toMatchObject({
      source: 'microphone',
    });
    // nothing was cut off, so nothing is said
    expect(flow.error).toBeNull();
  });

  it('during an analysis that then fails: Home, not a passage that cannot be read', async () => {
    const analysis = slowAnalysis();
    await toReading();
    const stopped = flow.stopReading();
    unplug(first);
    analysis.fail();
    await stopped;
    expect(flow.step).toBe('start');
    expect(flow.error).not.toBeNull();
  });

  it('after it was closed says nothing', async () => {
    await checkDone();
    flow.reset();
    unplug(first);
    expect(flow.error).toBeNull();
  });
});

describe('Skip while the sound check is analysed', () => {
  const analysed = async () => {
    let answer!: (r: CheckReport) => void;
    let fail!: (e: Error) => void;
    vi.mocked(checkAudio).mockReturnValue(
      new Promise((ok, no) => ((answer = ok), (fail = no))),
    );
    await checkDone();
    flow.skipCheck();
    return {
      answer: () => answer(report()),
      fail: () => fail(new Error('worker-failed')),
    };
  };

  it('stays on the passage when the result arrives, and keeps none of it', async () => {
    const check = await analysed();
    check.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(flow.step).toBe('passage');
    expect(flow.check).toBeNull();
    // not remembered: the next recording is checked
    flow.reset();
    await flow.startMic();
    expect(flow.step).toBe('checking');
  });

  it('does not end the reading that followed', async () => {
    const check = await analysed();
    flow.startReading();
    check.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(flow.step).toBe('recording');
  });

  it('a failure of the left check does not end the take', async () => {
    const check = await analysed();
    check.fail();
    await vi.advanceTimersByTimeAsync(0);
    expect(flow.step).toBe('passage');
    expect(flow.error).toBeNull();
    expect(first.close).not.toHaveBeenCalled();
  });
});

describe('storing the take', () => {
  const read = async () => {
    await checkDone();
    flow.startReading();
    await flow.stopReading();
    return vi.mocked(saveTake).mock.calls[0];
  };
  it('the switch of this take turns both parts off, and the result is shown from memory', async () => {
    await checkDone();
    flow.saveThis = false;
    vi.mocked(saveTake).mockResolvedValue({
      ...saved,
      progressSaved: false,
      recordingSaved: false,
    });
    flow.startReading();
    await flow.stopReading();
    const [settings, s] = vi.mocked(saveTake).mock.calls[0];
    expect(settings).toMatchObject({
      keepRecordings: false,
      keepProgress: false,
    });
    expect(flow.step).toBe('results');
    expect(flow.unsaved?.id).toBe(s.id);
    expect(flow.statusOf(s.id)).toBe('none');
    expect(memoryAudio.has(s.id)).toBe(true);
  });
  it('keeps the settings it began with when "Delete everything" in another tab resets them; a choice made since counts', async () => {
    const chosen = {
      keepRecordings: true,
      keepProgress: false,
      destinationId: 'drive',
    };
    const reset = () => {
      localStorage.clear();
      reloadSettings();
    };
    const turnedOff = () => updateSettings({ keepRecordings: false });
    for (const [meanwhile, asked] of [
      [reset, chosen],
      [turnedOff, { ...chosen, keepRecordings: false }],
    ] as const) {
      updateSettings({ ...chosen, introduced: true });
      flow.reset();
      await flow.startMic();
      await vi.advanceTimersByTimeAsync(10_000);
      flow.toPassage();
      flow.startReading();
      await vi.advanceTimersByTimeAsync(1000);
      meanwhile();
      await flow.stopReading();
      expect(vi.mocked(saveTake).mock.lastCall![0]).toMatchObject(asked);
    }
  });
  it('a recording that did not fit is said on the saved result', async () => {
    vi.mocked(saveTake).mockResolvedValue({
      ...saved,
      recordingSaved: false,
      recordingFailed: true,
    });
    const [, s] = await read();
    expect(flow.statusOf(s.id)).toBe('results');
    expect(justSaved.note).toContain('not enough space');
  });
  it('a browser that refuses: the result with the name of the failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(saveTake).mockRejectedValue(
      new DOMException('x', 'QuotaExceededError'),
    );
    await read();
    expect(flow.step).toBe('results');
    expect(flow.unsavedNote).toContain('QuotaExceededError');
  });
});

describe('a file', () => {
  const f = new File(['x'], 'a.wav');
  beforeEach(() => {
    vi.mocked(decodeFile).mockResolvedValue({
      samples: new Float32Array(1600),
      rate: 16000,
    });
    vi.mocked(analyzeFile).mockResolvedValue({
      passage: 'rainbow',
      take: { fatal: null, result },
    });
  });
  it('is analysed without a microphone or a check, and its text is remembered', async () => {
    const e = chosen(f);
    await flow.chooseFile(e);
    expect((e.target as HTMLInputElement).value).toBe('');
    expect(vi.mocked(saveTake).mock.calls[0][1]).toMatchObject({
      source: 'file',
      fileName: 'a.wav',
      passage: 'rainbow',
      sessionCheck: undefined,
    });
    expect(openMic).not.toHaveBeenCalled();
    expect(new TakeFlow('1.0').passage).toBe('rainbow');
  });
  it('waits for the storage choices on the first visit', async () => {
    updateSettings({ introduced: false });
    await flow.chooseFile(chosen(f));
    expect(flow.step).toBe('first-use');
    await flow.firstUseDone();
    expect(analyzeFile).toHaveBeenCalledOnce();
    expect(openMic).not.toHaveBeenCalled();
  });
  it('that cannot be read goes back Home with the reason; no file does nothing', async () => {
    vi.mocked(decodeFile).mockRejectedValue(new Error('x'));
    await flow.chooseFile(chosen());
    expect(flow.step).toBe('start');
    expect(flow.error).toBeNull();
    await flow.chooseFile(chosen(f));
    expect(flow.step).toBe('start');
    expect(flow.error).not.toBeNull();
  });
});

/** A file whose reading or analysis waits until it is answered. */
const slowFile = () => {
  let decoded!: () => void;
  let unreadable!: () => void;
  vi.mocked(decodeFile).mockReturnValue(
    new Promise((ok, no) => {
      decoded = () => ok({ samples: new Float32Array(1600), rate: 16000 });
      unreadable = () => no(new Error('x'));
    }),
  );
  const chosenFile = flow.chooseFile(chosen(new File(['x'], 'a.wav')));
  return {
    done: chosenFile,
    decoded: () => decoded(),
    unreadable: () => unreadable(),
  };
};
const onPage = (hash: string) => {
  location.hash = hash;
  router.route = parseHash(hash);
};
const refused = () =>
  vi.mocked(saveTake).mockResolvedValue({
    ...saved,
    progressSaved: false,
    recordingSaved: false,
  });
const failedTake = () =>
  vi.mocked(analyze).mockResolvedValue({
    fatal: { reason: 'speech' } as never,
  });

describe('one take at a time', () => {
  afterEach(() => onPage('#/'));
  const starts: [string, () => unknown][] = [
    ['Record', () => flow.record()],
    ['Start recording', () => flow.startMic()],
    ['a file', () => flow.chooseFile(chosen(new File(['x'], 'b.wav')))],
    ['the brand button', () => flow.home()],
  ];
  it.each(starts)(
    '%s during an analysis shows it, and starts and drops nothing',
    async (_, press) => {
      const analysis = slowAnalysis();
      await toReading();
      const stopped = flow.stopReading();
      onPage('#/progress');
      await press();
      expect(location.hash).toBe('#/');
      expect(flow.step).toBe('analyzing');
      expect(openMic).toHaveBeenCalledOnce();
      expect(decodeFile).not.toHaveBeenCalled();
      onPage('#/');
      analysis.answer();
      await stopped;
      expect(saveTake).toHaveBeenCalledOnce();
    },
  );

  it('Record while a bad file is read leaves no microphone behind Home', async () => {
    const file = slowFile();
    flow.record();
    await vi.advanceTimersByTimeAsync(0);
    file.unreadable();
    await file.done;
    expect(openMic).not.toHaveBeenCalled();
    expect(flow.step).toBe('start');
    expect(flow.error).not.toBeNull();
    await flow.startMic();
    expect(openMic).toHaveBeenCalledOnce();
  });

  // no screen offers this during an analysis: it stands for any way a microphone got there
  it.each([
    ['cannot be read', false],
    ['cannot be analysed', true],
  ])(
    'a file that %s closes a microphone on the way to Home',
    async (_, read) => {
      await checkDone();
      flow.reset();
      const again = mic();
      vi.mocked(openMic).mockResolvedValue(again);
      vi.mocked(analyzeFile).mockRejectedValue(new Error('x'));
      const file = slowFile();
      flow.micId = undefined;
      await flow.pickMic('a');
      if (read) file.decoded();
      else file.unreadable();
      await file.done;
      expect(again.close).toHaveBeenCalled();
      expect(flow.step).toBe('start');
    },
  );
});

describe('a take that was reset changes nothing when its work ends', () => {
  const untouched = () => {
    expect(flow.step).toBe('start');
    expect(flow.error).toBeNull();
    expect(flow.notSaved).toBeNull();
    expect(flow.unsaved).toBeNull();
    expect(justSaved.id).toBeNull();
    expect(location.hash).toBe('#/');
  };
  const stopThenReset = async () => {
    await toReading();
    const stopped = flow.stopReading();
    flow.reset();
    return stopped;
  };

  it('after the analysis: the finished take is still saved', async () => {
    const analysis = slowAnalysis();
    await toReading();
    const stopped = flow.stopReading();
    flow.reset();
    analysis.answer();
    await stopped;
    expect(saveTake).toHaveBeenCalledOnce();
    expect(memoryAudio.size).toBe(0);
    untouched();
  });
  it('after a failed analysis', async () => {
    vi.mocked(analyze).mockRejectedValue(new Error('x'));
    await stopThenReset();
    untouched();
  });
  it('after a failed check', async () => {
    failedTake();
    await stopThenReset();
    untouched();
  });
  it.each([
    ['stored', async () => saved],
    [
      'refused',
      async () => ({
        ...saved,
        progressSaved: false,
        recordingSaved: false,
      }),
    ],
    [
      'failing to store',
      async () => {
        throw new Error('x');
      },
    ],
  ])('while it is %s', async (_, outcome) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let go!: () => void;
    const gate = new Promise<void>((ok) => (go = ok));
    vi.mocked(saveTake).mockImplementation(async () => {
      await gate;
      return outcome();
    });
    await toReading();
    const stopped = flow.stopReading();
    await vi.waitFor(() => expect(saveTake).toHaveBeenCalledOnce());
    flow.reset();
    go();
    await stopped;
    expect(memoryAudio.size).toBe(0);
    untouched();
  });
  it.each(['decoded', 'unreadable'] as const)(
    'a file %s after it: not analysed, nothing said',
    async (end) => {
      const file = slowFile();
      flow.reset();
      file[end]();
      await file.done;
      expect(analyzeFile).not.toHaveBeenCalled();
      expect(saveTake).not.toHaveBeenCalled();
      untouched();
    },
  );
});

describe('where a result goes', () => {
  afterEach(() => onPage('#/'));
  const finishOn = async (hash: string) => {
    const analysis = slowAnalysis();
    const fatal = vi.mocked(analyze).getMockImplementation();
    await toReading();
    const stopped = flow.stopReading();
    onPage(hash);
    flow.leaveHome();
    analysis.answer();
    await stopped;
    return fatal;
  };
  const stopOn = async (hash: string) => {
    await toReading();
    onPage(hash);
    await flow.stopReading();
  };

  it.each(['#/live', '#/goal', '#/goal/edit'])(
    'saved while on %s: the page stays',
    async (hash) => {
      await finishOn(hash);
      expect(saveTake).toHaveBeenCalledOnce();
      expect(justSaved.id).not.toBeNull();
      expect(location.hash).toBe(hash);
    },
  );
  it.each(['#/map', '#/progress', '#/settings'])(
    'saved while on %s: the session page',
    async (hash) => {
      await finishOn(hash);
      expect(location.hash).toBe(sessionHash(justSaved.id!));
    },
  );
  it.each([
    ['fails a check', failedTake, 'not-saved'],
    ['is not stored', refused, 'results'],
  ] as const)(
    'a take that %s: Home from Map, so it is seen; Live stays',
    async (_, arrange, step) => {
      arrange();
      await stopOn('#/map');
      expect(flow.step).toBe(step);
      expect(location.hash).toBe('#/');
      flow.reset();
      onPage('#/');
      await stopOn('#/live');
      expect(flow.step).toBe(step);
      expect(location.hash).toBe('#/live');
    },
  );

  it('a take that fails a check on Home adds nothing to the history', async () => {
    failedTake();
    location.hash = '';
    await toReading();
    await flow.stopReading();
    expect(flow.step).toBe('not-saved');
    expect(location.hash).toBe('');
  });

  it('stopped from another page: what the browser left on is still told to the analysis', async () => {
    vi.mocked(openMic).mockResolvedValue(mic('a', { echoCancellation: true }));
    await stopOn('#/progress');
    expect(vi.mocked(analyze).mock.calls[0][3]).toBe(true);
  });
});

describe('small guards', () => {
  it.each([
    ['Record', () => flow.record()],
    ['the Stop ring', () => flow.pressStop()],
  ])(
    '%s pressed twice in quick succession does not stop the take that just started',
    async (_, press) => {
      await checkDone();
      flow.startReading();
      await vi.advanceTimersByTimeAsync(300);
      press();
      await vi.advanceTimersByTimeAsync(0);
      expect(flow.step).toBe('recording');
      await vi.advanceTimersByTimeAsync(300);
      press();
      await vi.waitFor(() => expect(analyze).toHaveBeenCalledOnce());
    },
  );

  it.each([
    ['reset (Delete and leave)', () => flow.reset()],
    ['the app closing', () => flow.dispose()],
  ])('%s stops the recorder and lets go of its audio', async (_, end) => {
    await toReading();
    first.stop.mockClear();
    end();
    expect(first.stop).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(5000);
    expect(flow.elapsed).toBeLessThan(3);
  });
});

/** A worker that never says anything (`silent`) or answers each call, as the real one does. */
class FakeWorker {
  static silent = 0;
  static made = 0;
  onmessage: ((e: unknown) => void) | null = null;
  onerror: (() => void) | null = null;
  readonly deaf = FakeWorker.made++ < FakeWorker.silent;
  terminate() {}
  postMessage(m: { id: number; type: string }) {
    if (this.deaf) return;
    const take = { fatal: null, result };
    queueMicrotask(() =>
      this.onmessage?.({
        data: {
          id: m.id,
          ok: true,
          result:
            m.type === 'check'
              ? report()
              : m.type === 'detect'
                ? { passage: 'rainbow', take }
                : take,
        },
      }),
    );
  }
}

describe('an analysis worker that stops answering', () => {
  beforeEach(async () => {
    vi.resetModules(); // a client with no worker yet
    const real = await vi.importActual<typeof import('./client')>('./client');
    vi.stubGlobal('Worker', FakeWorker);
    FakeWorker.made = 0;
    FakeWorker.silent = 0;
    vi.mocked(analyze).mockImplementation(real.analyze);
    vi.mocked(analyzeFile).mockImplementation(real.analyzeFile);
    vi.mocked(decodeFile).mockResolvedValue({
      samples: new Float32Array(1600),
      rate: 16000,
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const recording = async () => {
    await toReading();
    await vi.advanceTimersByTimeAsync(1000);
    return () => flow.stopReading();
  };
  const file = async () => () =>
    flow.chooseFile(chosen(new File(['x'], 'a.wav')));
  const sources = [
    ['a recording', recording],
    ['a file', file],
  ] as const;

  it.each(sources)('%s: tried once more, and saved', async (_, ready) => {
    FakeWorker.silent = 1;
    const done = (await ready())();
    await vi.advanceTimersByTimeAsync(200_000);
    await done;
    expect(saveTake).toHaveBeenCalledOnce();
    expect(flow.step).toBe('start');
    expect(flow.error).toBeNull();
  });

  it.each(sources)(
    '%s: silent twice says so, and a new take can start',
    async (source, ready) => {
      FakeWorker.silent = 2;
      const done = (await ready())();
      await vi.advanceTimersByTimeAsync(300_000);
      await done;
      expect(flow.error).not.toBeNull();
      // the microphone was not kept on for it, and a new one lands on the text
      expect(flow.step).toBe('start');
      if (source === 'a recording') expect(first.close).toHaveBeenCalled();
      await checkDone();
      flow.startReading();
      await vi.advanceTimersByTimeAsync(1000);
      await flow.stopReading();
      expect(saveTake).toHaveBeenCalledOnce();
    },
  );

  it('stopped on Home after leaving for Live: silent twice leaves no microphone on', async () => {
    FakeWorker.silent = 2;
    const stop = await recording();
    const done = stop();
    onPage('#/live');
    flow.leaveHome();
    await vi.advanceTimersByTimeAsync(300_000);
    await done;
    expect(first.close).toHaveBeenCalled();
    expect(flow.step).toBe('start');
    onPage('#/');
  });
});

describe('a saved result whose recording is only in memory', () => {
  let stopRouter: () => void;
  beforeEach(() => {
    stopRouter = startRouter(
      () => flow.step === 'recording' || flow.step === 'analyzing',
    );
  });
  afterEach(async () => {
    stopRouter();
    await go('#/');
    onPage('#/');
  });
  const go = async (hash: string) => {
    location.hash = hash;
    await vi.advanceTimersByTimeAsync(10);
  };
  const lost = {
    ...saved,
    recordingSaved: false,
    recordingFailed: true,
  };
  const finishOn = async (hash: string) => {
    const analysis = slowAnalysis();
    await toReading();
    await vi.advanceTimersByTimeAsync(1000);
    const stopped = flow.stopReading();
    await go(hash);
    flow.leaveHome();
    analysis.answer();
    await stopped;
    await vi.advanceTimersByTimeAsync(10);
    return justSaved.id!;
  };

  it.each([
    ['#/live', lost],
    ['#/goal', lost],
    ['#/live', { ...saved, recordingSaved: false }], // recordings are not kept
  ])(
    'finished on %s: its page opens on the way back to Home',
    async (hash, outcome) => {
      vi.mocked(saveTake).mockResolvedValue(outcome);
      const id = await finishOn(hash);
      expect(location.hash).toBe(hash);
      await go('#/');
      await vi.advanceTimersByTimeAsync(10);
      expect(location.hash).toBe(sessionHash(id));
      expect(justSaved.id).toBe(id);
      expect(justSaved.note !== '').toBe(!!outcome.recordingFailed);
      expect(memoryAudio.has(id)).toBe(true);
      // once shown, it ends as any result does
      await go('#/');
      expect(location.hash).toBe('#/');
      expect(justSaved.id).toBeNull();
      expect(memoryAudio.size).toBe(0);
    },
  );

  it('left unopened by another way, it is kept until shown', async () => {
    vi.mocked(saveTake).mockResolvedValue(lost);
    const id = await finishOn('#/live');
    await go('#/progress');
    await go('#/');
    expect(location.hash).toBe('#/');
    expect(memoryAudio.has(id)).toBe(true);
    await go(sessionHash(id));
    expect(justSaved.note).not.toBe('');
    await go('#/progress');
    expect(memoryAudio.size).toBe(0);
  });

  it('a stored recording is not waited for', async () => {
    await finishOn('#/live');
    await go('#/');
    expect(location.hash).toBe('#/');
    expect(justSaved.id).toBeNull();
  });

  it.each([
    ['reset', () => flow.reset()],
    [
      'a new take',
      async () => {
        vi.mocked(saveTake).mockResolvedValue(saved);
        vi.mocked(analyze).mockResolvedValue({ fatal: null, result });
        await flow.startMic();
        flow.startReading();
        await vi.advanceTimersByTimeAsync(1000);
        await flow.stopReading();
      },
    ],
  ])('%s replaces it', async (_, replace) => {
    vi.mocked(saveTake).mockResolvedValue(lost);
    const id = await finishOn('#/live');
    await replace();
    await vi.advanceTimersByTimeAsync(10);
    expect(memoryAudio.has(id)).toBe(false);
    await go('#/live');
    await go('#/');
    expect(location.hash).toBe('#/');
  });
});

describe('a double tap on Stop', () => {
  afterEach(() => onPage('#/'));
  it('from another page is not also Record', async () => {
    await toReading();
    await vi.advanceTimersByTimeAsync(1000);
    onPage('#/progress');
    flow.record();
    await vi.advanceTimersByTimeAsync(200);
    onPage('#/progress'); // the result may have taken them elsewhere
    flow.record();
    expect(location.hash).toBe('#/progress');
    expect(openMic).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(400);
    flow.record();
    expect(location.hash).toBe('#/');
  });
});

describe('opening the microphone', () => {
  it('shows from the press until the sound check, and a second press does nothing', async () => {
    let open!: (m: Mic) => void;
    vi.mocked(openMic).mockReturnValue(new Promise((ok) => (open = ok)));
    const first = flow.startMic();
    expect(flow.opening).toBe(true);
    flow.record();
    expect(openMic).toHaveBeenCalledTimes(1);
    open(mic());
    await first;
    expect(flow.opening).toBe(false);
    expect(flow.step).toBe('checking');
  });
  it('ends with an error, and with a release', async () => {
    vi.mocked(openMic).mockRejectedValue(
      new DOMException('no', 'NotAllowedError'),
    );
    await flow.startMic();
    expect(flow.opening).toBe(false);
    vi.mocked(openMic).mockReturnValue(new Promise(() => {}));
    void flow.startMic();
    expect(flow.opening).toBe(true);
    flow.release();
    expect(flow.opening).toBe(false);
  });
  it('a message about opening it does not follow to another page', async () => {
    vi.mocked(openMic).mockRejectedValue(
      new DOMException('no', 'NotAllowedError'),
    );
    await flow.startMic();
    expect(flow.error).toEqual(MIC_BLOCKED);
    flow.leaveHome();
    expect(flow.error).toBeNull();
  });
});

describe('the microphone during a long analysis', () => {
  it('is closed, and the take is still saved', async () => {
    const analysis = slowAnalysis();
    await toReading();
    await vi.advanceTimersByTimeAsync(1000);
    const done = flow.stopReading();
    await vi.advanceTimersByTimeAsync(MIC_HELD_MS - 1);
    expect(first.close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(first.close).toHaveBeenCalledOnce();
    expect(flow.step).toBe('analyzing');
    analysis.answer();
    await done;
    expect(saveTake).toHaveBeenCalledOnce();
  });

  it('after a failed check, Again opens it on the text', async () => {
    let answer!: () => void;
    const late = new Promise<void>((ok) => (answer = ok));
    vi.mocked(analyze).mockImplementation(async () => {
      await late;
      return { fatal: { reason: 'speech' } as never };
    });
    await checkDone();
    flow.saveThis = false;
    flow.startReading();
    await vi.advanceTimersByTimeAsync(1000);
    const done = flow.stopReading();
    await vi.advanceTimersByTimeAsync(MIC_HELD_MS);
    answer();
    await done;
    expect(flow.step).toBe('not-saved');
    const again = mic();
    vi.mocked(openMic).mockResolvedValue(again);
    flow.retake();
    await vi.advanceTimersByTimeAsync(0);
    expect(flow.step).toBe('passage');
    expect(flow.saveThis).toBe(false);
    flow.startReading();
    expect(again.start).toHaveBeenCalledOnce();
  });

  it('is kept when the analysis is done in time', async () => {
    failedTake();
    await toReading();
    await vi.advanceTimersByTimeAsync(1000);
    await flow.stopReading();
    await vi.advanceTimersByTimeAsync(MIC_HELD_MS * 2);
    expect(first.close).not.toHaveBeenCalled();
  });
});
