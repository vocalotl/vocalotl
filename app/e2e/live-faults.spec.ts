// Live when things go wrong: a pitch worker that dies without a word, a browser that refuses workers or has no
// microphone access; and the page opening at its top.
import { expect, test, type Page } from '@playwright/test';

/** While `__dead` is set, pitch audio is not delivered: the worker is there and says nothing. */
const deaf = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __dead: Worker | null; __die: boolean };
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...a: unknown[]) {
      // only pitch blocks carry the time they were sent
      const m = a[0] as { type?: string; sent?: number };
      if (w.__die && m.type === 'block' && m.sent) {
        w.__die = false;
        w.__dead = this;
      }
      if (w.__dead !== this) (post as (...a: unknown[]) => void).apply(this, a);
    } as Worker['postMessage'];
  });
const hz = (page: Page) => page.getByTestId('pitch-hz');

test('a pitch worker that dies silently: Live stopped, no reading, and Again works', async ({ page }) => {
  await deaf(page);
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(hz(page)).toHaveText(/^\d+$/, { timeout: 30_000 });
  await page.evaluate(
    () => void ((window as unknown as { __die: boolean }).__die = true),
  );
  await expect(page.getByTestId('live-state')).toHaveText('Stopped', {
    timeout: 15_000,
  });
  await expect(page.getByTestId('error')).toContainText('Live stopped');
  await expect(hz(page)).toHaveText('—');
  await expect(page.getByTestId('live-pill')).toHaveCount(0);
  await expect(page.locator('[data-run]')).toHaveCount(0);
  await page.getByTestId('live-again').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await expect(hz(page)).toHaveText(/^\d+$/, { timeout: 30_000 });
});

test('a refused worker does not stop the saved target from loading', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = Worker;
    window.Worker = class extends Real {
      constructor(url: string | URL, o?: WorkerOptions) {
        if (String(url).includes('live')) throw new Error('refused');
        super(url, o);
      }
    };
  });
  await page.goto('./#/live');
  await expect(page.getByTestId('target-chip')).toHaveAccessibleName(
    /^Target: .+\. Change$/,
  );
});

test('without access to the microphone the message has the focus', async ({ page }) => {
  await page.addInitScript(() => {
    delete (MediaDevices.prototype as { getUserMedia?: unknown }).getUserMedia;
  });
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('error')).toContainText('No microphone access');
  await expect(page.getByTestId('error')).toBeFocused();
});

test('opened by address or reloaded, Live is at its top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });
  for (const open of [() => page.goto('./#/live'), () => page.reload()]) {
    await open();
    await expect(page.locator('#main')).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(0);
  }
});
