// Specs seed only the numbers they are about. A saved session the app reads is complete (lib/parseSaved.ts), so after
// seeding, every row gets what a fresh analysis would also have: nothing given by a spec is changed.
import type { Page } from '@playwright/test';

export async function completeSeeds(page: Page) {
  await page.evaluate(async () => {
    type Obj = Record<string, unknown>;
    const reading = {
      value: null,
      unit: 'dB',
      usable: 0,
      tier: 'measured',
      suppressed: 'not-computed',
    };
    const cues = {
      f0MedianHz: null,
      f0MedianCi: null,
      f0P90Hz: null,
      f0SdSt: null,
      f0VoicedSeconds: 25,
      scale: 1,
      scaleCi: [0.98, 1.02],
      ceilingHz: 5000,
      vowelTokens: 50,
      f2NormMedian: null,
      sPeakHzMedian: null,
      vowelDispersion: null,
      h1h2StarDb: null,
      cppsDb: null,
    };
    const passage = {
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
    };
    const checks = {
      sample_rate: 16000,
      seconds: 60,
      peak_db: -18,
      peak_abs: 0.13,
      clip_frac: 0,
      voiced_seconds: 25,
      noise_floor_db: -60,
      snr_db: 31,
      digital_silence_frac: 0,
      pause_floor_change_db: 0,
      pause_runs: [],
      band_db: [],
      findings: [],
      thresholds: { provisional: true },
    };
    const voice = {
      weight: {
        h1h2Star: reading,
        h2h4Star: reading,
        h1a3Star: reading,
        method: 'seed',
        formantCeilingHz: null,
        tokens: 0,
        frames: 0,
        trackerWorstErrorDb: null,
      },
      cpps: { vowels: reading, method: 'seed', fit: null },
      conditions: { f0MedianHz: null, problemFlags: [] },
    };
    const whole: Obj = {
      methodVersion: 2,
      passage: 'rainbow',
      result: {
        cues,
        passage,
        checks,
        flags: [],
        quality: { excluded: {}, notes: [] },
        voice,
      },
    };
    const isObj = (v: unknown): v is Obj =>
      typeof v === 'object' && v !== null && !Array.isArray(v);
    /** `have`, with what `want` has and it lacks. */
    const fill = (have: Obj, want: Obj): Obj => {
      const out = { ...have };
      for (const [k, w] of Object.entries(want))
        if (out[k] === undefined) out[k] = w;
        else if (isObj(out[k]) && isObj(w) && k !== 'excluded')
          out[k] = fill(out[k] as Obj, w);
      return out;
    };
    /** As one analysis writes it: pitch numbers wherever there is the voice for them, one vowel count. */
    const consistent = (seeded: Obj, row: Obj): Obj => {
      const given = seeded.result as { cues?: Obj; passage?: Obj };
      const r = row.result as { cues: Obj; passage: Obj };
      const c = r.cues;
      if ((c.f0VoicedSeconds as number) >= 2) {
        c.f0MedianHz ??= 150;
        c.f0P90Hz ??= (c.f0MedianHz as number) * 1.2;
        c.f0SdSt ??= 2;
      }
      const tokens =
        given.passage?.vowelTokens ?? given.cues?.vowelTokens ?? c.vowelTokens;
      c.vowelTokens = r.passage.vowelTokens = tokens;
      return row;
    };
    const open = indexedDB.open('vocalotl');
    const db = await new Promise<IDBDatabase>((ok, fail) => {
      open.onsuccess = () => ok(open.result);
      open.onerror = () => fail(open.error);
    });
    const tx = db.transaction('sessions', 'readwrite');
    const store = tx.objectStore('sessions');
    const all = store.getAll();
    all.onsuccess = () => {
      for (const row of all.result as Obj[])
        if (!row.recordingOnly) store.put(consistent(row, fill(row, whole)));
    };
    await new Promise((ok) => (tx.oncomplete = ok));
    db.close();
  });
}
