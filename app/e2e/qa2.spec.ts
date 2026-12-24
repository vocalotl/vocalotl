import { completeSeeds } from './support/complete';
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
            cues: {
              f0MedianHz: f0,
              f0MedianCi: [f0 - 4, f0 + 4],
              f0P90Hz: f0 * 1.3,
              f0SdSt: 3,
              f0VoicedSeconds: 25,
              scale: 0.95,
              scaleCi: [0.94, 0.96],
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
              snrDb: 30,
              clipFrac: 0,
            },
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
  await completeSeeds(page);
  await page.reload();
  await expect(page.getByTestId('start-mic')).toBeVisible();
}
const FOUR: [number, Id][] = [
  [30, 'rainbow'],
  [20, 'wind'],
  [10, 'bakery'],
  [2, 'storm'],
];

const ALL: Id[] = ['rainbow', 'wind', 'bakery', 'storm'];

// O5 (docs/design/qa2-review-1.md, option A): the texts you have are chips in a 2-column grid, all visible, none wider than the screen.
for (const width of [360, 390, 412])
  for (const n of [2, 3, 4])
    test(`Progress with ${n} texts: the 2 x 2 text grid stays on screen at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const ids = ALL.slice(0, n);
      await seed(
        page,
        ids.map((id, i) => [30 - i * 7, id] as [number, Id]),
      );
      await page.goto('./#/progress');
      const filter = page.getByTestId('passage-filter');
      await expect(filter.getByRole('button')).toHaveCount(n);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      const boxes = [];
      for (const id of ids) {
        const box = await page.getByTestId(`filter-${id}`).boundingBox();
        expect(box!.x, id).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width, id).toBeLessThanOrEqual(width);
        expect(box!.height, id).toBeGreaterThanOrEqual(44);
        expect(box!.height, id).toBeLessThan(50); // a name never wraps inside its chip
        boxes.push(box!);
      }
      // two columns: the 1st and 2nd share a row, the 3rd starts the next one
      expect(boxes[1].y).toBe(boxes[0].y);
      expect(boxes[1].x).toBeGreaterThan(boxes[0].x);
      if (n > 2) expect(boxes[2].y).toBeGreaterThan(boxes[0].y);
      if (n > 2) expect(boxes[2].x).toBe(boxes[0].x);
      // exactly one chip is pressed, and it is the text of the latest session
      await expect(filter.locator('button[aria-pressed="true"]')).toHaveCount(
        1,
      );
      await expect(page.getByTestId(`filter-${ids[n - 1]}`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

test('the picker names a text with one session in the singular', async ({ page }) => {
  await seed(page, FOUR);
  await page.getByTestId('start-mic').click();
  await page.getByTestId('skip-check').click();
  await expect(page.getByTestId('start-reading')).toBeVisible();
  await expect(page.getByTestId('pick-bakery')).toHaveAccessibleName(
    'Bakery, 1 session',
  );
  await expect(page.getByTestId('pick-wind')).toHaveAccessibleName(
    'North Wind, 1 session',
  );
});

test('a plain disclosure label is at least 24 px tall (Live, "How ranges are set")', async ({ page }) => {
  await page.goto('./#/live');
  await page.getByTestId('target-chip').click();
  const box = await page
    .locator('details > summary', { hasText: 'How ranges are set' })
    .boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(24);
});
