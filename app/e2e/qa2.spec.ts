import { expect, test, type Page } from '@playwright/test';

// Release 1 internal QA, round 2 (docs/qa/release-1-internal-qa-round-2.md): fixes found on the four texts and in the
// WCAG 2.1 AA audit.
const DAY = 86400000;
type Id = 'rainbow' | 'wind' | 'bakery' | 'storm';

/** One session per entry (days ago, text), oldest first. */
async function seed(page: Page, rows: [number, Id][]) {
  await page.goto('./');
  await expect(page.getByTestId('start-mic')).toBeVisible();
  await page.evaluate(
    async ({ rows, DAY }) => {
      const open = indexedDB.open('vocalotl');
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        open.onsuccess = () => ok(open.result);
        open.onerror = () => fail(open.error);
      });
      const tx = db.transaction('sessions', 'readwrite');
      rows.forEach(([d, passage], i) => {
        const f0 = 170 + i * 3;
        tx.objectStore('sessions').put({
          id: `r${i}`,
          createdAt: new Date(Date.now() - d * DAY).toISOString(),
          source: 'file',
          passage,
          device: { userAgent: 'seed', sampleRate: 16000 },
          appVersion: '0.1.0',
          methodVersion: 2,
          result: {
            cues: { f0MedianHz: f0, f0MedianCi: [f0 - 4, f0 + 4], f0P90Hz: f0 * 1.3, f0SdSt: 3, f0VoicedSeconds: 25, scale: 0.95, scaleCi: [0.94, 0.96], ceilingHz: 5000, vowelTokens: 50 },
            passage: { durationS: 60, wordsInScript: 100, wordsFound: 100, garbageFrac: 0, creakFrac: 0, vowelConfMean: 0.9, vowelIntervals: 60, vowelTokens: 50, snrDb: 30, clipFrac: 0 },
            checks: { findings: [] },
            flags: [],
          },
        });
      });
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    },
    { rows, DAY },
  );
  await page.reload();
  await expect(page.getByTestId('start-mic')).toBeVisible();
}
const FOUR: [number, Id][] = [
  [30, 'rainbow'],
  [20, 'wind'],
  [10, 'bakery'],
  [2, 'storm'],
];

for (const width of [360, 390, 412])
  test(`Progress with all four texts: the text control wraps and stays on screen at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await seed(page, FOUR);
    await page.goto('./#/progress');
    const filter = page.getByTestId('passage-filter');
    await expect(filter.getByRole('button')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    for (const id of ['rainbow', 'wind', 'bakery', 'storm']) {
      const box = await page.getByTestId(`filter-${id}`).boundingBox();
      expect(box!.x, id).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, id).toBeLessThanOrEqual(width);
      // a name never wraps inside its button
      expect(box!.height, id).toBeLessThan(50);
    }
  });

test('the picker names a text with one session in the singular', async ({ page }) => {
  await seed(page, FOUR);
  await page.getByTestId('start-mic').click();
  await page.getByTestId('skip-check').click();
  await expect(page.getByTestId('start-reading')).toBeVisible();
  await expect(page.getByTestId('pick-bakery')).toHaveAccessibleName('Bakery, 1 session');
  await expect(page.getByTestId('pick-wind')).toHaveAccessibleName('North Wind, 1 session');
});

test('a plain disclosure label is at least 24 px tall (Practice, "What happens to my voice?")', async ({ page }) => {
  await page.goto('./#/practice');
  const box = await page.locator('details > summary', { hasText: 'What happens to my voice?' }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(24);
});
