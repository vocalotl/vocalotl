// What a finished take becomes: the session record, and what is said about storing it. Pure.
import { MAX_USER_AGENT } from './drive/validate';
import type { AnalysisResult } from './analysis';
import type { Mic } from './capture';
import type { TakeOutcome } from './destination';
import type { CheckReport } from './dsp';
import { METHOD_VERSION } from './method';
import type { PassageId } from './passages';
import { STORE_RATE } from './pcm';
import type { TakeStatus } from './sessionsStore.svelte';
import { newId, type Session } from './storage';

export interface Take {
  result: AnalysisResult;
  passage: PassageId;
  /** Sample rate it was recorded at. */
  rate: number;
  /** The microphone it came from; without one the take is a file. */
  mic?: Pick<Mic, 'label' | 'settings'>;
  fileName?: string;
  check?: CheckReport;
  appVersion: string;
}

export function sessionOf(t: Take): Session {
  return {
    id: newId(),
    createdAt: new Date().toISOString(),
    source: t.mic ? 'microphone' : 'file',
    passage: t.passage,
    fileName: t.fileName,
    device: {
      userAgent: navigator.userAgent.slice(0, MAX_USER_AGENT),
      label: t.mic?.label,
      settings: t.mic?.settings as Record<string, unknown> | undefined,
      sampleRate: t.rate,
    },
    sessionCheck: t.check,
    result: t.result,
    appVersion: t.appVersion,
    methodVersion: METHOD_VERSION,
  };
}

/// The session as the page shows it while its recording is only in memory.
export const withAudio = (s: Session, pcm: Int16Array | null): Session =>
  pcm
    ? {
        ...s,
        audio: {
          rate: STORE_RATE,
          samples: pcm.length,
          bytes: pcm.byteLength,
        },
      }
    : s;

export function storedStatus(o: TakeOutcome): TakeStatus {
  if (o.progressSaved) return o.recordingSaved ? 'both' : 'results';
  return o.recordingOnly ? 'recording' : 'none';
}
