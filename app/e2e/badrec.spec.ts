import { completeSeeds } from './support/complete';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { variants } from './support/synth';
import { fixture, untilFixtureEnds } from './support/fixture';

// Bad recordings (docs/design/bad-recordings.md, owner answers in bad-recordings-review-1.md, 2026-12-21): a take that fails a hard
// check is "Not saved" and nothing is stored; a saved take with a softer problem leaves one measure out ("Not compared · reason"),
// and the Progress point is hollow. Every recording here is a synthetic variant of the committed fixture (e2e/support/synth.ts).
const DAY = 86400000;
const V = variants();
const file = (name: string, buffer: Buffer) => ({
  name,
  mimeType: 'audio/wav',
  buffer,
});

async function clean(page: Page, where: string) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    .analyze();
  expect(
    r.violations.map(
      (v) => `${where} ${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`,
    ),
  ).toEqual([]);
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow, `${where} overflow`).toBeLessThanOrEqual(0);
}

/** How many sessions are stored (the whole point of "Not saved" is that this stays 0). */
async function stored(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((ok, fail) => {
        const open = indexedDB.open('vocalotl');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const names = Array.from(db.objectStoreNames);
          let n = 0;
          let left = names.length;
          if (!left) return ok(0);
          for (const name of names) {
            const c = db.transaction(name).objectStore(name).count();
            c.onsuccess = () => {
              n += c.result;
              if (--left === 0) {
                db.close();
                ok(n);
              }
            };
          }
        };
      }),
  );
}

// [variant, reason, headline, fix, meter shown]
const REASONS: [keyof typeof V, string, string, string, boolean][] = [
  ['quiet', 'quiet', 'Too quiet', 'Hold the mic a hand’s width away.', true],
  ['noise', 'noise', 'Too noisy', 'Find a quieter room.', true],
  ['short', 'short', 'Too short', 'Read to the end.', true],
  // stopped early, then quiet: the words found are the first ones of the text
  ['stopped', 'short', 'Too short', 'Read to the end.', true],
  ['text', 'text', 'Didn’t match the text', 'Read the words on screen.', true],
  // another text with little unmatched audio: its words are scattered over the script, so not "Too short"
  [
    'textQuiet',
    'text',
    'Didn’t match the text',
    'Read the words on screen.',
    true,
  ],
  ['speech', 'speech', 'Not enough speech', 'Read the passage aloud.', false],
];

test.describe('a take that fails a hard check is not saved', () => {
  for (const [key, reason, head, fix, meter] of REASONS)
    test(`${key}: "${head}", a Not saved tag, Again; nothing is stored`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.goto('./');
      await page
        .getByTestId('file-input')
        .setInputFiles(file(`${key}.wav`, V[key]));
      const card = page.getByTestId('not-saved');
      await expect(card).toBeVisible({ timeout: 90_000 });
      await expect(card).toHaveAttribute('data-reason', reason);
      await expect(page.getByTestId('not-saved-reason')).toHaveText(head);
      await expect(page.getByTestId('not-saved-reason')).toBeFocused();
      await expect(card).toContainText('Not saved');
      await expect(card).toContainText(fix);
      await expect(page.getByTestId('not-saved-meter')).toHaveCount(
        meter ? 1 : 0,
      );
      if (reason === 'text' || reason === 'short')
        await expect(page.getByTestId('not-saved-meter')).toHaveAttribute(
          'aria-label',
          /of \d+ words heard; \d+ needed\./,
        );
      // no session page, no result, nothing in storage
      await expect(page.getByTestId('pitch')).toHaveCount(0);
      await expect(page).not.toHaveURL(/#\/session\//);
      expect(await stored(page)).toBe(0);
      // Again from a file goes back to Home to choose another
      await page.getByTestId('retake').click();
      await expect(page.getByTestId('start-mic')).toBeVisible();
      await page.getByRole('link', { name: 'Progress' }).first().click();
      await expect(page.getByTestId('no-sessions')).toBeVisible();
    });

  test('the microphone path: the text read is not the text on screen -> "Didn’t match the text", Again goes back to the text', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('./');
    await page.getByTestId('start-mic').click();
    await expect(page.getByTestId('check-result')).toBeVisible({
      timeout: 30_000,
    });
    await page.getByTestId('continue').click();
    await page.getByTestId('pick-storm').click(); // the fake microphone reads the Rainbow Passage
    const t0 = Date.now();
    await page.getByTestId('start-reading').click();
    await untilFixtureEnds(page, t0, 5.7);
    await page.getByTestId('stop-reading').click();
    await expect(page.getByTestId('not-saved')).toBeVisible({
      timeout: 90_000,
    });
    await expect(page.getByTestId('not-saved-reason')).toHaveText(
      'Didn’t match the text',
    );
    await expect(page.getByTestId('not-saved')).toHaveAttribute(
      'data-reason',
      'text',
    );
    expect(await stored(page)).toBe(0);
    await page.getByTestId('retake').click();
    await expect(page.getByTestId('start-reading')).toBeVisible();
    await expect(page.getByTestId('passage')).toContainText(
      'Last summer a sudden storm',
    );
    await expect(page.locator('.timer')).toHaveText('0:00');
  });

  for (const key of ['text', 'quiet'] as const)
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ])
      for (const scheme of ['light', 'dark'] as const)
        test(`axe: Not saved (${key}) at ${w} px, ${scheme}`, async ({ page }) => {
          test.setTimeout(120_000);
          await page.setViewportSize({ width: w, height: h });
          await page.emulateMedia({ colorScheme: scheme });
          await page.goto('./');
          await page
            .getByTestId('file-input')
            .setInputFiles(file(`${key}.wav`, V[key]));
          await expect(page.getByTestId('not-saved')).toBeVisible({
            timeout: 90_000,
          });
          await clean(page, `not-saved ${key} ${w} ${scheme}`);
          const retake = await page.getByTestId('retake').boundingBox();
          expect(retake!.height).toBeGreaterThanOrEqual(44);
        });
});

test.describe('a saved take with a softer problem leaves one measure out', () => {
  test('noise 15-20 dB: breathiness and resonance are "Not compared · Too noisy", pitch and weight count', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('./');
    await page
      .getByTestId('file-input')
      .setInputFiles(file('noisy17.wav', V.noisy17));
    await expect(page.getByTestId('pitch')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId('resonance-excluded')).toContainText(
      'Not compared · Too noisy',
    );
    await expect(page.getByTestId('vq-breath-excluded')).toContainText(
      'Not compared · Too noisy',
    );
    await expect(page.getByTestId('vq-breath')).toHaveAttribute(
      'data-state',
      'excluded',
    );
    await expect(page.getByTestId('vq-weight')).not.toHaveAttribute(
      'data-state',
      'excluded',
    );
    await expect(page.getByTestId('vq-weight-excluded')).toHaveCount(0);
    await expect(page.getByTestId('pitch')).not.toContainText('Not compared');
    expect(await stored(page)).toBeGreaterThan(0);
    await clean(page, 'session with exclusions');
  });

  test('noise 11-15 dB (Not saved under the earlier 15 dB limit): saved, breathiness and resonance not compared', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('./');
    await page
      .getByTestId('file-input')
      .setInputFiles(file('noisy13.wav', V.noisy13));
    await expect(page.getByTestId('pitch')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId('not-saved')).toHaveCount(0);
    await expect(page.getByTestId('resonance-excluded')).toContainText(
      'Not compared · Too noisy',
    );
    await expect(page.getByTestId('vq-breath-excluded')).toContainText(
      'Not compared · Too noisy',
    );
    await expect(page.getByTestId('vq-weight-excluded')).toHaveCount(0);
    expect(await stored(page)).toBeGreaterThan(0);
    // the noise note's sentence fits a narrow screen with text at 200 %
    await page.setViewportSize({ width: 320, height: 780 });
    await page.evaluate(
      () => (document.documentElement.style.fontSize = '200%'),
    );
    await page
      .getByRole('button', { name: /of \d+ fine|note/ })
      .first()
      .click();
    const note = page.getByTestId('flag-noise');
    await note.getByText('Why', { exact: true }).click();
    const why = note.getByText(
      'Pitch still counts, unless someone else was talking.',
    );
    await expect(why).toBeVisible();
    const box = (await why.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    expect(
      await why.evaluate((e) => e.scrollWidth - e.clientWidth),
    ).toBeLessThanOrEqual(0);
  });

  test('a band under 5 kHz: resonance and weight, not breathiness', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('./');
    await page
      .getByTestId('file-input')
      .setInputFiles(file('lowband.wav', V.lowband));
    await expect(page.getByTestId('pitch')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByTestId('resonance-excluded')).toContainText(
      'Not compared · No high sounds',
    );
    await expect(page.getByTestId('vq-weight-excluded')).toContainText(
      'Not compared · No high sounds',
    );
    await expect(page.getByTestId('vq-breath-excluded')).toHaveCount(0);
  });

  test('two saved sessions: the resonance row of the comparison says "Not compared" and the reason, pitch still compares', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('./');
    await page
      .getByTestId('file-input')
      .setInputFiles(file('clean.wav', readFileSync(fixture)));
    await expect(page.getByTestId('pitch')).toBeVisible({ timeout: 90_000 });
    await page.goto('./');
    await page
      .getByTestId('file-input')
      .setInputFiles(file('noisy17.wav', V.noisy17));
    await expect(page.getByTestId('resonance-excluded')).toBeVisible({
      timeout: 90_000,
    });
    await expect(page.getByTestId('compare-resonance')).toContainText(
      'Not compared',
    );
    await expect(page.getByTestId('compare-resonance')).toContainText(
      'Too noisy',
    );
    await expect(page.getByTestId('compare-pitch')).not.toContainText(
      'Not compared',
    );
  });
});

/** Sessions oldest first (days ago); the last one has resonance and breathiness left out. Same device for all. */
async function seed(page: Page, n: number, excludeLast: boolean) {
  await page.goto('./');
  await expect(page.getByTestId('start-mic')).toBeVisible();
  await page.evaluate(
    async ({ n, excludeLast, DAY }) => {
      const open = indexedDB.open('vocalotl');
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        open.onsuccess = () => ok(open.result);
        open.onerror = () => fail(open.error);
      });
      const tx = db.transaction('sessions', 'readwrite');
      const reading = (v: number) => ({
        value: v,
        unit: 'dB',
        usable: 500,
        tier: 'measured',
        suppressed: null,
      });
      for (let i = 0; i < n; i++) {
        const last = i === n - 1;
        const f0 = 170 + i * 2;
        const sc = 0.94 + i * 0.01;
        tx.objectStore('sessions').put({
          id: `h${i}`,
          createdAt: new Date(Date.now() - (n - 1 - i) * 7 * DAY).toISOString(),
          source: 'file',
          passage: 'rainbow',
          device: { userAgent: 'seed', sampleRate: 16000 },
          appVersion: '0.1.0',
          methodVersion: 2,
          result: {
            cues: {
              f0MedianHz: f0,
              f0MedianCi: [f0 - 4, f0 + 4],
              f0P90Hz: f0 * 1.3,
              f0SdSt: 3,
              f0VoicedSeconds: 25,
              scale: sc,
              scaleCi: [sc - 0.01, sc + 0.01],
              ceilingHz: 5000,
              vowelTokens: 50,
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
              snrDb: last && excludeLast ? 17 : 30,
              clipFrac: 0,
            },
            checks: { findings: [] },
            flags: [],
            quality:
              last && excludeLast
                ? { excluded: { scale: 'noise', breath: 'noise' }, notes: [] }
                : { excluded: {}, notes: [] },
            voice: {
              weight: { h1h2Star: reading(5 + (i % 2)) },
              cpps: { vowels: reading(last ? 14 : 10 + (i % 2)) },
              conditions: { f0MedianHz: f0, problemFlags: [] },
            },
          },
        });
      }
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    },
    { n, excludeLast, DAY },
  );
  await completeSeeds(page);
  await page.reload();
  await expect(page.getByTestId('start-mic')).toBeVisible();
}

test.describe('Progress', () => {
  test('a left-out take is a hollow point with its reason, off the trend line; the other points are solid', async ({ page }) => {
    await seed(page, 6, true);
    await page.goto('./#/progress');
    await expect(page.getByTestId('charts')).toBeVisible();
    // resonance chart: 6 points, one hollow, labelled
    const reson = page.getByTestId('pt-scale');
    await expect(reson).toHaveCount(6);
    await expect(page.getByTestId('hollow-scale')).toHaveCount(1);
    await expect(page.getByTestId('hollow-label-scale')).toHaveText(
      'Too noisy',
    );
    await expect(page.getByTestId('hollow-pitch')).toHaveCount(0); // pitch counts
    // the trend line joins the five solid points only: 5 segments' worth of path commands (M + 4 L)
    const d = await page
      .locator('[data-testid="pt-scale"]')
      .first()
      .evaluate((g) =>
        g.closest('svg')!.querySelector('path.trend')!.getAttribute('d')!,
      );
    expect((d.match(/L/g) ?? []).length).toBe(4);
    // the claim: resonance is not compared, pitch is
    await expect(page.getByTestId('trend-scale')).toContainText('Not compared');
    await expect(page.getByTestId('trend-scale')).toContainText('Too noisy');
    await expect(page.getByTestId('trend-pitch')).not.toContainText(
      'Not compared',
    );
    // breathiness chart: a hollow point with the reason; weight has none
    await expect(
      page.getByTestId('vq-chart-breath').getByTestId('vq-hollow'),
    ).toHaveCount(1);
    await expect(
      page.getByTestId('vq-chart-breath').getByTestId('vq-hollow-label'),
    ).toHaveText('Too noisy');
    await expect(
      page.getByTestId('vq-chart-weight').getByTestId('vq-hollow'),
    ).toHaveCount(0);
    await expect(
      page.getByTestId('vq-chart-breath').getByRole('img'),
    ).toHaveAttribute('aria-label', /./);
    // the chart's text alternative names the reason through the session summary on focus is covered by axe below
    await clean(page, 'progress with a hollow point');
  });

  for (const [w, h] of [
    [1440, 900],
    [390, 844],
  ])
    test(`axe: Progress with a hollow point at ${w} px, dark`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.emulateMedia({ colorScheme: 'dark' });
      await seed(page, 6, true);
      await page.goto('./#/progress');
      await expect(page.getByTestId('hollow-scale')).toHaveCount(1);
      await clean(page, `progress hollow ${w} dark`);
    });

  test('without a left-out take there is no hollow point', async ({ page }) => {
    await seed(page, 6, false);
    await page.goto('./#/progress');
    await expect(page.getByTestId('pt-scale')).toHaveCount(6);
    await expect(page.getByTestId('hollow-scale')).toHaveCount(0);
    await expect(page.getByTestId('trend-scale')).not.toContainText(
      'Not compared',
    );
  });
});
