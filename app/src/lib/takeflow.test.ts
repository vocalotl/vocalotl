import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze, analyzeFile, checkAudio } from './client';
import { decodeFile } from './audio';
import { openMic, type Mic } from './capture';
import { saveTake } from './destination';
import type { CheckReport } from './dsp';
import { justSaved } from './sessionsStore.svelte';
import { updateSettings } from './settingsStore.svelte';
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
    ['the Home route is left', () => flow.leaveStart()],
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
