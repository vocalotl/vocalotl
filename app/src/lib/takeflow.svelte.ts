// The flow of one take: before you start, sound check, reading, analysis, and the result or the reason it was not saved.
// It owns the microphone, the running recorder and the timer; App.svelte draws the screen of the current `step`.
import { decodeFile } from './audio';
import { REQUESTED, type Mic, type Recorder } from './capture';
import { analyze, analyzeFile, checkAudio, resample16k } from './client';
import { pendingDelete } from './deferredDelete.svelte';
import { saveTake } from './destination';
import type { CheckReport } from './dsp';
import { explainError, MIC_LOST, type Message } from './errors';
import { CHECK_S, LevelTracker, meterPos, zoneOf } from './level';
import { MicHolder } from './micholder';
import { listMics, rememberMic, savedMic, type MicInfo } from './micpref';
import {
  DEFAULT_PASSAGE,
  loadLastPassage,
  passageCounts,
  PASSAGES,
  saveLastPassage,
  type PassageId,
} from './passages';
import { STORE_RATE, toInt16 } from './pcm';
import {
  BLOCKING,
  findingsToFlags,
  settingsFlag,
  type Fatal,
  type Flag,
} from './quality';
import { drawsOwnHeader, router, sessionHash } from './router.svelte';
import {
  bumpSessions,
  justSaved,
  type TakeStatus,
} from './sessionsStore.svelte';
import {
  settingsOf,
  storageSettings,
  updateSettings,
} from './settingsStore.svelte';
import { memoryAudio, type Session } from './storage';
import type { StorageSettings } from './storageSettings';
import { sessionOf, storedStatus, withAudio } from './takeresult';
import type { Thresholds } from './thresholds';

export type Step =
  | 'start'
  | 'first-use'
  | 'checking'
  | 'check-result'
  | 'passage'
  | 'recording'
  | 'analyzing'
  | 'not-saved'
  | 'results';

/// The steps shown in focus mode: no navigation, a stepper and a close button.
const FOCUS: Step[] = [
  'first-use',
  'checking',
  'check-result',
  'passage',
  'recording',
  'not-saved',
];
export const isFocusStep = (s: Step) => FOCUS.includes(s);

/// The stepper of focus mode. "Before you start" is a step of the first recording only.
export const stepperOf = (s: Step): { steps: string[]; current: number } => ({
  steps:
    s === 'first-use'
      ? ['Before you start', 'Sound check', 'Read']
      : ['Sound check', 'Read', 'Result'],
  current: s === 'not-saved' ? 2 : s === 'passage' || s === 'recording' ? 1 : 0,
});

/// An analysis not done after this long does not keep the microphone on any more (ms).
export const MIC_HELD_MS = 10_000;

export class TakeFlow {
  step = $state<Step>('start');
  error = $state.raw<Message | null>(null);
  /** The message about opening the microphone: it belongs to the page it happened on. */
  #openError: Message | null = null;
  /** From a press on a start button until the sound check, an error or a release. */
  opening = $state(false);
  /** Why the last take was not saved: a take that failed a hard check is dropped, never stored. */
  notSaved = $state<Fatal | null>(null);
  /** A session the browser did not store: its result page is shown from memory. */
  unsaved = $state<Session | null>(null);
  unsavedNote = $state('');
  #unsavedStatus = $state<TakeStatus>('none');
  /** This take only: off, and nothing of it is written. On at every new recording. */
  saveThis = $state(true);

  /** The text to read: the one used last, unless another is picked on the reading screen. */
  passage = $state<PassageId>(loadLastPassage() ?? DEFAULT_PASSAGE);
  #usual = $state<PassageId>(loadLastPassage() ?? DEFAULT_PASSAGE);
  counts = $state(passageCounts([]));
  /** Another text than usual is picked: it is said once that a text is compared only with itself. */
  readonly sayOnce = $derived(
    this.passage !== this.#usual &&
      PASSAGES.some((p) => p.id !== this.passage && this.counts[p.id] > 0),
  );

  micLabel = $state('');
  micId = $state<string | undefined>();
  mics = $state<MicInfo[]>([]);
  /** Seconds into the sound check or the reading. */
  elapsed = $state(0);
  check = $state<CheckReport | null>(null);
  checkFlags = $state<Flag[]>([]);
  readonly blocked = $derived(
    this.checkFlags.some((f) => f.level === 'problem' && BLOCKING.has(f.id)),
  );

  #level = $state(0);
  #loudRms = $state(0);
  #clipShare = $state(0);
  thresholds = $state<Thresholds | null>(null);
  /** Input level as a position on the meter, and its zone. */
  readonly pos = $derived(
    this.thresholds ? meterPos(this.#level, this.thresholds) : 0,
  );
  readonly zone = $derived(
    this.thresholds
      ? zoneOf(this.#loudRms, this.#clipShare, this.thresholds)
      : null,
  );

  readonly #held = new MicHolder();
  #recorder: Recorder | null = null;
  #tracker: LevelTracker | null = null;
  #timer: ReturnType<typeof setInterval> | undefined;
  /** The take or file in hand. Work that awaits keeps the number it started with and, once it is old, changes nothing. */
  #take = 0;
  #readingSince = 0;
  /** The storage settings when the take began. */
  #settings = settingsOf();
  #stoppedAt = -Infinity;
  /** The last take analysed came from the microphone: "Again" after it opens one if it has been closed. */
  #fromMic = false;
  /** A file chosen before "Before you start" was shown waits for it, like the first microphone recording. */
  #pendingFile: File | null = null;
  /** Microphones whose check passed earlier in this page visit: their check is not asked again. */
  readonly #checked = new Map<string, { report: CheckReport; flags: Flag[] }>();
  readonly #version: string;

  constructor(appVersion: string) {
    this.#version = appVersion;
  }

  /** The saved sessions changed. With nothing remembered in this browser, start from the latest session's text. */
  setSessions = (newestFirst: Session[]) => {
    this.counts = passageCounts(newestFirst);
    if (!loadLastPassage() && newestFirst.length && this.step === 'start')
      this.passage = this.#usual = newestFirst[0].passage;
  };

  /** What is stored of the take on this result page; a pending Delete shows "nothing". */
  statusOf = (id: string): TakeStatus => {
    if (pendingDelete.session?.id === id) return 'none';
    if (justSaved.id === id) return justSaved.status;
    return this.unsaved?.id === id ? this.#unsavedStatus : 'none';
  };

  /** Drop everything of the take and go to Home. */
  reset = () => {
    this.#pendingFile = null;
    memoryAudio.clear();
    this.#dropTake();
    this.error = null;
    this.unsaved = null;
    justSaved.id = null;
    justSaved.unseen = false;
    location.hash = '#/';
  };

  /** The app closes: no timer and no microphone is left running. */
  dispose = () => {
    this.#stopTake();
    this.#closeMic();
  };

  /** Another route was opened. A take that is recording goes on: the navigation shows its Stop and timer there, the top bar
   *  its badge. Any other microphone would be on unseen, and is released. */
  leaveHome = () => {
    if (this.error && this.error === this.#openError) this.error = null;
    if (this.step !== 'recording') this.release();
  };

  /** The microphone is released, or one still being opened abandoned, and a take not yet finished is dropped. One being
   *  analysed is finished and goes on. */
  release = () => {
    if (this.#unfinished) this.#dropTake();
    else this.#closeMic();
  };

  /** The brand button, "go to Home": a take that is recording or analysed is gone back to, not dropped. */
  home = () => {
    if (this.#showAnalysis()) return;
    if (this.step === 'recording') location.hash = '#/';
    else this.reset();
  };

  /** One take at a time: while one is analysed, what would start or drop one shows it instead. */
  #showAnalysis(): boolean {
    if (this.step !== 'analyzing') return false;
    location.hash = '#/';
    return true;
  }

  /** A take that is on a screen of focus mode and can still be lost. */
  get #unfinished() {
    return (
      isFocusStep(this.step) &&
      this.step !== 'first-use' &&
      (this.step !== 'not-saved' || this.#mic !== null)
    );
  }

  /** To the start of Home without going there: the person may be on another page. */
  #dropTake() {
    this.#take++;
    this.#stopTake();
    this.#closeMic();
    this.#level = 0;
    this.elapsed = 0;
    this.notSaved = null;
    this.step = 'start';
  }

  /** The input went away on its own: what was cut off is neither saved nor scored. */
  #micLost(mic: Mic) {
    if (this.#mic !== mic) return;
    // the take had ended before it went
    if (this.step === 'analyzing') return this.#closeMic();
    this.release();
    this.error = MIC_LOST;
  }

  /** After a take that was not saved: back to the text, with the microphone opened again if it has been closed (a passed
   *  check is remembered); a file goes to Home. */
  retake = () => {
    this.notSaved = null;
    this.elapsed = 0;
    this.#level = 0;
    if (this.#mic) this.step = 'passage';
    else if (this.#fromMic) void this.#micAgain();
    else this.reset();
  };

  /** A new microphone for the next take of the same sitting: the switch of this take stays as set. */
  async #micAgain() {
    this.step = 'start';
    const keep = this.saveThis;
    await this.startMic();
    this.saveThis = keep;
  }

  /** The Record button of the navigation: stop a recording, resume a flow in progress, otherwise start one. */
  record = () => {
    if (this.step === 'recording') {
      this.pressStop();
      return;
    }
    // the second tap of a double tap on Stop, which is now Record again
    if (performance.now() - this.#stoppedAt < 500) return;
    if (this.#showAnalysis()) return;
    location.hash = '#/';
    if (!isFocusStep(this.step)) void this.startMic();
  };

  #failedToOpen(e: unknown) {
    this.error = this.#openError = { ...explainError(e) };
  }

  startMic = async () => {
    if (this.#showAnalysis() || this.opening) return;
    this.error = null;
    this.saveThis = true;
    if (!storageSettings.introduced) {
      this.step = 'first-use';
      return;
    }
    this.opening = true;
    try {
      if (!(await this.#openMic(savedMic()))) return;
      this.opening = false;
      this.#beginCheck();
    } catch (e) {
      this.opening = false;
      this.#failedToOpen(e);
    }
  };

  firstUseDone = async () => {
    updateSettings({ introduced: true });
    const f = this.#pendingFile;
    this.#pendingFile = null;
    if (f) await this.#processFile(f);
    else await this.startMic();
  };

  refreshMics = async () => {
    try {
      this.mics = await listMics();
    } catch {
      this.mics = [];
    }
  };

  /** Another microphone: the sound check is per microphone, so it starts again. */
  pickMic = async (id: string) => {
    if (
      id === this.micId ||
      this.step === 'checking' ||
      this.step === 'recording'
    )
      return;
    this.error = null;
    try {
      this.#closeMic();
      rememberMic(id);
      if (await this.#openMic(id)) this.#beginCheck();
    } catch (e) {
      this.reset(); // clears the error, so it is set after
      this.#failedToOpen(e);
    }
  };

  get #mic() {
    return this.#held.mic;
  }
  /** False if it was abandoned before it was ready. */
  async #openMic(id: string | undefined): Promise<boolean> {
    const mic = await this.#held.open(
      id,
      () => rememberMic(undefined),
      this.thresholds?.fullScale,
    );
    if (!mic) return false;
    mic.onEnded(() => this.#micLost(mic));
    this.micLabel = mic.label;
    this.micId = mic.settings.deviceId;
    await this.refreshMics();
    return this.#mic === mic;
  }
  #closeMic() {
    this.opening = false;
    this.#held.close();
  }
  get #micKey() {
    return this.micId ?? this.micLabel;
  }
  /** Settings the browser kept on although the microphone was asked for none. */
  #settingsFlags() {
    return settingsFlag(
      { ...REQUESTED },
      (this.#mic?.settings ?? {}) as Record<string, unknown>,
    );
  }

  /** Record with a fresh level history; `everyMs` updates the clock and the level words. */
  #startTake(mic: Mic, everyMs: number, ontick?: () => void) {
    const tracker = new LevelTracker(mic.rate);
    this.#tracker = tracker;
    this.#level = 0;
    this.#loudRms = 0;
    this.#clipShare = 0;
    this.#recorder = mic.start((rms, clipped, n) => {
      this.#level = rms;
      tracker.push(rms, clipped, n);
    });
    const t0 = performance.now();
    this.elapsed = 0;
    this.#timer = setInterval(() => {
      this.elapsed = (performance.now() - t0) / 1000;
      if (this.#tracker) {
        this.#loudRms = this.#tracker.loud();
        this.#clipShare = this.#tracker.clipShare();
      }
      ontick?.();
    }, everyMs);
  }
  /** Stop the recorder and the clock; the audio, or null when nothing was recording. */
  #stopTake(): Float32Array | null {
    clearInterval(this.#timer);
    const audio = this.#recorder?.stop() ?? null;
    this.#recorder = null;
    return audio;
  }

  #beginCheck() {
    const known = this.#checked.get(this.#micKey);
    if (known) {
      this.check = known.report;
      this.checkFlags = known.flags;
      this.step = 'passage';
    } else this.runCheck();
  }
  runCheck = () => {
    if (!this.#mic) return;
    this.#take++;
    this.check = null;
    this.checkFlags = [];
    this.step = 'checking';
    this.#startTake(this.#mic, 100, () => {
      if (this.elapsed >= CHECK_S) void this.#finishCheck();
    });
  };
  /** No check is kept, as for a recording that never had one, and nothing is remembered for the next recording. */
  skipCheck = () => {
    this.#take++;
    this.#stopTake();
    this.check = null;
    this.checkFlags = [];
    this.step = 'passage';
  };
  async #finishCheck() {
    const take = this.#take;
    const mic = this.#mic;
    const audio = this.#stopTake();
    if (!audio || !mic) return;
    try {
      const report = await checkAudio(audio, mic.rate);
      // skipped or left while it was analysed
      if (take !== this.#take) return;
      this.check = report;
      this.checkFlags = findingsToFlags(
        this.check.findings,
        this.#settingsFlags(),
      );
      if (!this.blocked)
        this.#checked.set(this.#micKey, {
          report: this.check,
          flags: this.checkFlags,
        });
      this.step = 'check-result';
    } catch (e) {
      if (take !== this.#take) return;
      const msg = explainError(e);
      this.reset();
      this.error = msg;
    }
  }
  toPassage = () => {
    this.step = 'passage';
  };

  startReading = () => {
    if (!this.#mic) return;
    this.#settings = settingsOf();
    this.#startTake(this.#mic, 200);
    this.#readingSince = performance.now();
    this.step = 'recording';
  };
  /** Stop as pressed. A second press right after the start, as in a double tap, is not one. */
  pressStop = () => {
    const now = performance.now();
    if (now - this.#readingSince < 500) return;
    this.#stoppedAt = now;
    void this.stopReading();
  };
  /** Drop the take so far and wait for the next press of Record. */
  restartReading = () => {
    this.#stopTake();
    this.elapsed = 0;
    this.#level = 0;
    this.step = 'passage';
  };
  stopReading = async () => {
    const audio = this.#stopTake();
    if (!audio || !this.#mic) return;
    await this.#finish(audio, this.#mic.rate);
  };

  /** A file was chosen in a file input. */
  chooseFile = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = ''; // the same file can be chosen again
    if (!f || this.#showAnalysis()) return;
    this.#closeMic(); // the file takes the place of a microphone still opening
    if (!storageSettings.introduced) {
      this.#pendingFile = f;
      this.step = 'first-use';
      return;
    }
    await this.#processFile(f);
  };
  async #processFile(f: File) {
    this.step = 'analyzing';
    this.#settings = settingsOf();
    this.saveThis = true; // a file has no sound check, so no switch: the settings decide
    const take = ++this.#take;
    try {
      const pcm = await decodeFile(f);
      if (take !== this.#take) return;
      this.check = null;
      await this.#finish(pcm.samples, pcm.rate, f);
    } catch (err) {
      if (take !== this.#take) return;
      this.#closeMic();
      this.error = explainError(err);
      this.step = 'start';
    }
  }

  async #finish(audio: Float32Array, rate: number, file?: File) {
    const id = ++this.#take;
    // all of the take is read now: the microphone may be released, and the screen used, while it is analysed
    const mic = file ? undefined : (this.#mic ?? undefined);
    const processed = !file && this.#settingsFlags().length > 0;
    const check = this.check ?? undefined;
    const keep = this.saveThis;
    const began = this.#settings;
    // stopped from another page: nothing there would show a microphone kept for another try
    if (router.route !== 'home') this.#closeMic();
    this.step = 'analyzing';
    this.error = null;
    this.#fromMic = !file;
    const hold =
      mic &&
      setTimeout(() => {
        if (this.#mic === mic) this.#closeMic();
      }, MIC_HELD_MS);
    try {
      const { passage, take } = file
        ? // a file is of any text: found by the gate on each graph, the one used last first
          await analyzeFile(audio, rate, this.#usual)
        : {
            passage: this.passage,
            // processing left on by the browser: weight is then not compared
            take: await analyze(audio, rate, this.passage, processed),
          };
      if (id === this.#take) {
        this.passage = passage;
        memoryAudio.clear();
        justSaved.unseen = false; // this take takes the place of one not yet seen
      }
      if (take.fatal) {
        if (id !== this.#take) return;
        this.notSaved = take.fatal;
        this.step = 'not-saved';
        this.#goTo('#/');
        return;
      }
      const s = sessionOf({
        result: take.result,
        passage,
        rate,
        mic,
        fileName: file?.name,
        check,
        appVersion: this.#version,
      });
      if (id === this.#take) {
        saveLastPassage(passage);
        this.#usual = passage;
      }
      // Always made, at 16 kHz mono, so the analysis can be run on it again: a take that is not stored still plays from
      // memory until the page closes.
      const pcm = await pcmOf(audio, rate);
      await this.#store(s, pcm, keep, began, id);
      if (id !== this.#take) return;
      this.#closeMic();
      this.step = this.unsaved ? 'results' : 'start';
      this.#goTo(this.unsaved ? '#/' : sessionHash(s.id));
    } catch (e) {
      if (id !== this.#take) return;
      this.error = explainError(e);
      // back to the passage with a clean timer, not the length of the take that failed
      this.elapsed = 0;
      this.#level = 0;
      if (file || !this.#mic) {
        this.#closeMic();
        this.step = 'start';
      } else this.step = 'passage';
    } finally {
      clearTimeout(hold);
    }
  }

  /** Show where a finished take went, unless the person is on Live or a goal screen: they stay there. */
  #goTo(hash: string) {
    // already on Home, nothing is added to the history
    if (hash === '#/' && router.route === 'home') return;
    if (!drawsOwnHeader(router.route)) location.hash = hash;
  }

  /** Store the take as the storage settings and this take's switch say; what is not stored is shown from memory. */
  async #store(
    s: Session,
    pcm: Int16Array | null,
    keep: boolean,
    began: StorageSettings,
    take: number,
  ) {
    const settings = settingsOf(began);
    const inMemory = () => {
      if (pcm) memoryAudio.set(s.id, { id: s.id, rate: STORE_RATE, pcm });
    };
    try {
      const saved = await saveTake(
        {
          ...settings,
          keepRecordings: settings.keepRecordings && keep,
          keepProgress: settings.keepProgress && keep,
        },
        $state.snapshot(s) as Session,
        pcm,
      );
      if (saved.progressSaved) bumpSessions();
      if (take !== this.#take) return;
      if (!saved.recordingSaved && !saved.recordingOnly) inMemory();
      if (saved.progressSaved) {
        justSaved.id = s.id;
        justSaved.status = storedStatus(saved);
        justSaved.unseen = justSaved.open =
          !saved.recordingSaved && drawsOwnHeader(router.route);
        justSaved.note = saved.recordingFailed
          ? 'Your result is saved, but the recording is not. There was not enough space. Delete old recordings in Settings to free space.'
          : '';
        this.unsaved = null;
        return;
      }
      this.unsaved = withAudio(s, pcm);
      this.#unsavedStatus = storedStatus(saved);
      this.unsavedNote = '';
    } catch (e) {
      // on this device only; the name says which failure it was (e.g. UnknownError)
      console.error('Save failed', e);
      if (take !== this.#take) return;
      inMemory();
      this.unsaved = withAudio(s, pcm);
      this.#unsavedStatus = 'none';
      this.unsavedNote = `Not saved (${(e as Error)?.name || 'Error'}). Gone when you close this page.`;
    }
  }
}

async function pcmOf(
  audio: Float32Array,
  rate: number,
): Promise<Int16Array | null> {
  try {
    return toInt16(
      rate === STORE_RATE ? audio : await resample16k(audio, rate),
    );
  } catch {
    return null;
  }
}
