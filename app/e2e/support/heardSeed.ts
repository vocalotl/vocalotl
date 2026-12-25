// A synthetic saved session and the map helpers of the heard-as specs.
import { completeSeeds } from './complete';
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const cases = (
  JSON.parse(
    readFileSync(
      resolve(import.meta.dirname, '../../src/lib/m3_parity.fixture.json'),
      'utf8',
    ),
  ) as {
    cases: {
      values: Record<string, number | null>;
      v_ln_s: number;
      p_true: number;
      less_certain: boolean;
    }[];
  }
).cases;
const c = cases.find(
  (x) =>
    !x.less_certain &&
    x.p_true > 0.68 &&
    x.p_true < 0.85 &&
    Object.values(x.values).every((v) => v !== null),
)!;
const v = c.values as Record<string, number>;
const hz = (st: number) => 100 * 2 ** (st / 12);
const scale = Math.exp(v.ln_s);
export const SESSION = {
  id: 'heard1',
  createdAt: '2026-12-20T10:00:00Z',
  source: 'file',
  device: { userAgent: 'seed', sampleRate: 16000 },
  appVersion: 'test',
  result: {
    cues: {
      f0MedianHz: hz(v.f0_med),
      f0MedianCi: [hz(v.f0_med) * 0.97, hz(v.f0_med) * 1.03],
      f0P90Hz: hz(v.f0_p90),
      f0SdSt: v.f0_sd,
      f0VoicedSeconds: 25,
      scale,
      scaleCi: [scale * 0.97, scale * 1.03],
      ceilingHz: 5000,
      vowelTokens: 50,
      f2NormMedian: v.f2n,
      sPeakHzMedian: Math.exp(v.ln_speak),
      vowelDispersion: v.vdisp,
    },
    passage: {
      durationS: 47,
      wordsInScript: 100,
      wordsFound: 100,
      garbageFrac: 0,
      creakFrac: 0,
      vowelConfMean: 0.9,
      vowelIntervals: 60,
      vowelTokens: 50,
      snrDb: 31,
      clipFrac: 0,
    },
    checks: { peak_db: -18, clip_frac: 0, snr_db: 31, findings: [] },
    flags: [],
  },
};

/** The same session, dated `createdAt`. */
export const heardSession = (createdAt: string) => ({ ...SESSION, createdAt });

/** null: a first visit, no choice made. */
export async function start(
  page: Page,
  setting: 'on' | 'map' | 'off' | null,
  session: object = SESSION,
) {
  await page.goto('./');
  await page.evaluate(
    async ({ s, setting }) => {
      if (setting) localStorage.setItem('vocalotl-perception', setting);
      const open = indexedDB.open('vocalotl', 3);
      open.onupgradeneeded = () => {
        const d = open.result;
        if (!d.objectStoreNames.contains('sessions'))
          d.createObjectStore('sessions', { keyPath: 'id' }).createIndex(
            'by-date',
            'createdAt',
          );
        if (!d.objectStoreNames.contains('audio'))
          d.createObjectStore('audio', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('marks'))
          d.createObjectStore('marks', { keyPath: 'key' });
      };
      const db: IDBDatabase = await new Promise((res, rej) => {
        open.onsuccess = () => res(open.result);
        open.onerror = () => rej(open.error);
      });
      await new Promise<void>((res, rej) => {
        const tx = db.transaction('sessions', 'readwrite');
        tx.objectStore('sessions').put(s);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
      db.close();
    },
    { s: session, setting },
  );
  await completeSeeds(page);
}

/** A voice of the real table: clearly on the feminine side, running past an end, or less certain. */
export async function voice(page: Page, kind: 'clear' | 'past' | 'less') {
  return page.evaluate(async (kind) => {
    const r = await (await fetch('./data/voices.json')).json();
    const { less, lo, hi } = r.heard;
    const i = (r.clip as string[]).findIndex((clip, i) =>
      !clip
        ? false
        : kind === 'less'
          ? less[i] === 1
          : !less[i] &&
              (kind === 'past'
                ? hi[i] > 1.6 && lo[i] < 1.4
                : lo[i] >= 0.3 && hi[i] <= 1.4),
    );
    return r.clip[i] as string;
  }, kind);
}

export async function openMap(page: Page, query = '') {
  await page.goto('about:blank');
  await page.goto(`./#/map${query}`);
  await expect(page.getByTestId('plot')).toBeVisible();
}
