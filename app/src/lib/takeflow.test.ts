import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze, analyzeFile, checkAudio } from './client';
import { decodeFile } from './audio';
import { openMic, type Mic } from './capture';
import { saveTake } from './destination';
import type { CheckReport } from './dsp';
import { justSaved } from './sessionsStore.svelte';
import { updateSettings } from './settingsStore.svelte';
import { parseHash, router } from './router.svelte';
import { memoryAudio } from './storage';
import {
  isFocusStep,
  sessionHash,
  stepperOf,
  TakeFlow,
} from './takeflow.svelte';
import { mkSession } from './testkit';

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
const mic = (id = 'a') =>
  ({
    rate: 16000,
    label: `Mic ${id}`,
    settings: { deviceId: id },
    start: vi.fn(() => ({ stop: () => new Float32Array(1600) })),
    onEnded: vi.fn(),
    close: vi.fn(),
  }) satisfies Mic;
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
    expect(flow.error).toBe(
      'The microphone is in use by another app. Close it and try again.',
    );
    await vi.advanceTimersByTimeAsync(60_000);
    expect(flow.error).not.toBe('');
    vi.mocked(openMic).mockResolvedValue(mic('b'));
    await flow.pickMic('b');
    expect(flow.error).toBe('');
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
    expect(flow.error).not.toBe('');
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
    expect(flow.error).not.toBe('');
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
    const two = pending();
    const starts = [flow.startMic(), flow.startMic()];
    const [a, b] = [mic('a'), mic('b')];
    one(a);
    two(b);
    await Promise.all(starts);
    expect(a.close).toHaveBeenCalledOnce();
    expect(b.close).not.toHaveBeenCalled();
    expect(b.start).toHaveBeenCalledOnce();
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
    expect(flow.error).not.toBe('');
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
      expect(flow.error).toBe(
        'Microphone lost. Reconnect it, then press Start.',
      );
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
    expect(flow.error).not.toBe('');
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
  });

  it('during an analysis that then fails: Home, not a passage that cannot be read', async () => {
    const analysis = slowAnalysis();
    await toReading();
    const stopped = flow.stopReading();
    unplug(first);
    analysis.fail();
    await stopped;
    expect(flow.step).toBe('start');
    expect(flow.error).not.toBe('');
  });

  it('after it was closed says nothing', async () => {
    await checkDone();
    flow.reset();
    unplug(first);
    expect(flow.error).toBe('');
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
    expect(flow.error).toBe('');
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
    expect(flow.error).toBe('');
    await flow.chooseFile(chosen(f));
    expect(flow.step).toBe('start');
    expect(flow.error).not.toBe('');
  });
});
