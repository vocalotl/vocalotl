// An analysis that gets no answer: the page's watchdog tries once more on a new worker, then says so and frees the screen.
import { expect, test, type Page } from '@playwright/test';
import { fixture } from './support/fixture';

/** The first `n` analyses asked of a worker are never delivered to it. */
const lose = (page: Page, n: number) =>
  page.addInitScript((lost) => {
    const w = window as unknown as { __lost: number };
    w.__lost = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...a: unknown[]) {
      const type = (a[0] as { type?: string })?.type;
      if ((type === 'detect' || type === 'analyze') && w.__lost < lost)
        w.__lost++;
      else (post as (...a: unknown[]) => void).apply(this, a);
    } as Worker['postMessage'];
  }, n);
const lost = (page: Page, n: number) =>
  page.waitForFunction(
    (k) => (window as unknown as { __lost: number }).__lost === k,
    n,
  );
const loaded = (page: Page) =>
  page.waitForFunction(() => '__preload' in window);
const open = async (page: Page) => {
  await page.clock.install();
  await page.goto('./#/');
};
const upload = (page: Page) =>
  page.getByTestId('file-input').setInputFiles(fixture);

test('one lost analysis: tried again by itself, and the file gets its result', async ({ page }) => {
  await lose(page, 1);
  await open(page);
  await loaded(page);
  await upload(page);
  await lost(page, 1);
  await page.clock.runFor(31_000);
  await expect(page).toHaveURL(/#\/session\//, { timeout: 60_000 });
});

test('lost twice: the reason is said, and the next analysis works', async ({ page }) => {
  await lose(page, 2);
  await open(page);
  await loaded(page);
  await upload(page);
  await lost(page, 1);
  await page.clock.runFor(31_000);
  await lost(page, 2);
  await page.clock.runFor(121_000);
  await expect(page.getByTestId('error')).toBeVisible();
  await expect(page.getByTestId('start-mic')).toBeEnabled();
  await upload(page);
  await expect(page).toHaveURL(/#\/session\//, { timeout: 60_000 });
});

test('the aligner model never arrives: not left on Analysing', async ({ page, context }) => {
  let asked = 0;
  await context.route('**/data/align.bin', () => void asked++);
  await open(page);
  await upload(page);
  for (const n of [1, 2]) {
    await expect.poll(() => asked).toBe(n);
    // the other files arrive meanwhile; from the last of their bytes the silence counts
    await page.waitForTimeout(3000);
    await page.clock.runFor(n === 1 ? 31_000 : 121_000);
  }
  await expect(page.getByTestId('error')).toBeVisible();
  await expect(page.getByTestId('start-mic')).toBeEnabled();
});
