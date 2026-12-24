// Seeds for the specs that need saved sessions or a goal on a fresh page. Synthetic data only.
import { completeSeeds } from './complete';
import { expect, type Page } from '@playwright/test';

const DAY = 86_400_000;
const CUES = {
  f0P90Hz: 260,
  f0SdSt: 3,
  f0VoicedSeconds: 25,
  ceilingHz: 5000,
  vowelTokens: 50,
};

export interface Seed {
  id: string;
  daysAgo: number;
  f0: number;
  scale: number;
  /** Breathiness (CPPS, dB) the session stored; none = stored without voice measures. */
  breath?: number;
}
export const session = (s: Seed, now = Date.now()) => ({
  id: s.id,
  createdAt: new Date(now - s.daysAgo * DAY).toISOString(),
  source: 'file',
  device: { userAgent: 'seed', sampleRate: 16000 },
  appVersion: '0.1.0',
  methodVersion: 2,
  result: {
    cues: {
      ...CUES,
      f0MedianHz: s.f0,
      f0MedianCi: [s.f0 * 0.97, s.f0 * 1.03],
      scale: s.scale,
      scaleCi: [s.scale - 0.025, s.scale + 0.025],
    },
    passage: {
      durationS: 60,
      wordsInScript: 100,
      wordsFound: 100,
      garbageFrac: 0,
      creakFrac: 0,
      vowelConfMean: 0.9,
      vowelIntervals: 60,
      vowelTokens: 50,
      snrDb: 30,
      clipFrac: 0,
    },
    checks: { findings: [] },
    flags: [],
    ...(s.breath === undefined
      ? {}
      : {
          voice: {
            weight: {},
            cpps: {
              vowels: {
                value: s.breath,
                unit: 'dB',
                usable: 3000,
                tier: 'measured',
                suppressed: null,
              },
              method: 'praat-6.4-compatible',
              fit: 'robust',
            },
            conditions: { f0MedianHz: s.f0, problemFlags: [] },
          },
        }),
  },
});
/** Three recordings with a breathiness reading: the baseline of the Live breathiness row. */
export const BREATHY: Seed[] = [
  { id: 'b1', daysAgo: 6, f0: 190, scale: 1, breath: 14 },
  { id: 'b2', daysAgo: 5, f0: 192, scale: 1, breath: 14.4 },
  { id: 'b3', daysAgo: 4, f0: 188, scale: 1, breath: 13.6 },
];
export const SIX: Seed[] = [
  { id: 'a', daysAgo: 42, f0: 190, scale: 0.96 },
  { id: 'b', daysAgo: 35, f0: 195, scale: 0.99 },
  { id: 'c', daysAgo: 28, f0: 192, scale: 1.02 },
  { id: 'd', daysAgo: 20, f0: 240, scale: 1.08 },
  { id: 'e', daysAgo: 9, f0: 198, scale: 1.1 },
  { id: 'f', daysAgo: 2, f0: 200, scale: 1.15 },
];

export async function seed(page: Page, list: Seed[] = SIX, now = Date.now()) {
  await page.goto('./');
  await expect(page.getByTestId('start-mic')).toBeVisible();
  await page.evaluate(
    async (sessions) => {
      const open = indexedDB.open('vocalotl');
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        open.onsuccess = () => ok(open.result);
        open.onerror = () => fail(open.error);
      });
      const tx = db.transaction(['sessions'], 'readwrite');
      for (const s of sessions) tx.objectStore('sessions').put(s);
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    },
    list.map((s) => session(s, now)),
  );
  await completeSeeds(page);
}

export type Obj =
  | { o: 'ignore' | 'keep' | 'raise' | 'lower' }
  | { o: 'target'; lo: number; hi: number };
export const IGN: Obj = { o: 'ignore' };
export function goalOf(
  start: string,
  obj: Record<string, Obj> | null,
  favs: string[] = [],
  baseId: string | null = null,
) {
  return {
    v: 1,
    id: 'g1',
    name: start === 'mix' ? 'My mix' : 'My goal',
    start,
    baseId,
    obj: obj && { f0: IGN, p90: IGN, var: IGN, sc: IGN, ...obj },
    favs,
    updatedAt: Date.now(),
  };
}

export async function setGoal(page: Page, g: unknown) {
  await page.evaluate(
    (x) => localStorage.setItem('vocalotl-goal', JSON.stringify(x)),
    g,
  );
  await page.reload(); // the app reads the stored goal when it starts
}
