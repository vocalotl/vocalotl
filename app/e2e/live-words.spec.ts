// Live: what it says when something fails, and the target sheet while it listens
// (docs/design/mockups/small-fixes.html, mic-words.html).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { installFakeVoice } from './support/fakeVoice';

type Kept = { __workers: Worker[] };
/** Keep the workers, so that a test can make one fail. */
const keepWorkers = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as Kept & { Worker: typeof Worker };
    w.__workers = [];
    const W = w.Worker;
    w.Worker = class extends W {
      constructor(u: string | URL, o?: WorkerOptions) {
        super(u, o);
        if (String(u).includes('livepitch')) w.__workers.push(this);
      }
    } as typeof Worker;
  });
const failPitch = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as Kept).__workers
      .at(-1)!
      .dispatchEvent(new Event('error')),
  );
const state = (page: Page) => page.getByTestId('live-state');
const error = (page: Page) => page.getByTestId('error');
const listen = async (page: Page) => {
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(state(page)).toHaveText('Listening');
};
const block = (page: Page, name: string) =>
  page.addInitScript((n) => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('no', n));
  }, name);
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

test('a worker that fails while listening: the microphone released, "Live stopped", and Again works', async ({ page }) => {
  const voice = await installFakeVoice(page);
  await keepWorkers(page);
  await listen(page);
  await failPitch(page);
  await expect(error(page)).toHaveText('Live stopped');
  await expect(state(page)).toHaveText('Stopped');
  await expect.poll(async () => (await voice.tracks()).live).toBe(0);
  await expect(page.getByTestId('live-again')).toBeFocused();
  await expect(page.getByText('Speak and your pitch appears')).toHaveCount(0);
  await axe(page);
  await page.getByTestId('live-again').click();
  await expect(state(page)).toHaveText('Listening');
  await expect(error(page)).toHaveCount(0);
});

test('on a small screen the message is scrolled into view and the focus is on the button in place of Start', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await block(page, 'NotAllowedError');
  await page.goto('./#/live');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByTestId('live-start').click();
  await expect(error(page)).toHaveText(
    /Microphone blocked\s*Allow it in your browser\./,
  );
  await expect(error(page)).toBeInViewport({ ratio: 1 });
  const header = await page.locator('header').first().boundingBox();
  expect((await error(page).boundingBox())!.y).toBeGreaterThanOrEqual(
    header!.y + header!.height - 1,
  );
  await expect(page.getByTestId('live-start')).toBeFocused();
  await axe(page);
});

test('without a network, a Start that fails says so and keeps Start', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', { get: () => false });
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new Error('no network'));
  });
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(error(page)).toHaveText(/You are offline\s*Connect\./);
  await expect(state(page)).toHaveText('Not started');
  await expect(page.getByTestId('live-start')).toBeEnabled();
  await expect(page.getByTestId('live-reload')).toHaveCount(0);
});

for (const width of [320, 390, 768, 1280])
  for (const scheme of ['light', 'dark'] as const)
    test(`target sheet while listening, ${width} px ${scheme}: Stop keeps its place, Use beside or above`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 700 });
      await installFakeVoice(page);
      await listen(page);
      const stop = page.getByTestId('live-stop');
      const before = (await stop.boundingBox())!;
      await page.getByTestId('target-chip').click();
      const use = page.getByTestId('target-use');
      await expect(state(page)).toHaveText('Listening');
      await expect(page.getByTestId('mic-picker')).toBeDisabled();
      const after = (await stop.boundingBox())!;
      expect(Math.abs(after.x - before.x)).toBeLessThan(1);
      expect(Math.abs(after.y - before.y)).toBeLessThan(1);
      const u = (await use.boundingBox())!;
      if (width < 640) expect(u.y + u.height).toBeLessThanOrEqual(after.y);
      else {
        expect(u.x + u.width).toBeLessThanOrEqual(after.x);
        expect(Math.abs(u.y - after.y)).toBeLessThan(1);
      }
      // no name runs out of its tile
      await page.getByTestId('target-andro').click();
      expect(
        await page
          .getByRole('radiogroup', { name: 'Target' })
          .evaluate(
            (g) =>
              [...g.querySelectorAll<HTMLElement>('.t')].filter(
                (t) =>
                  t.getBoundingClientRect().right >
                  t.closest('button')!.getBoundingClientRect().right,
              ).length,
          ),
      ).toBe(0);
      // the last of the page scrolls clear of the dock
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const dock = (await page.locator('.dock').boundingBox())!;
      const last = (await page.locator('main > :last-child').boundingBox())!;
      expect(last.y + last.height).toBeLessThanOrEqual(dock.y);
      await axe(page);
    });

test('target sheet: keyboard order, Stop leaves the sheet open with the focus on Use', async ({ page }) => {
  const voice = await installFakeVoice(page);
  await listen(page);
  await page.getByTestId('target-chip').click();
  await page.getByTestId('target-fem').focus();
  const order: (string | null)[] = [];
  for (let i = 0; i < 8 && order.at(-1) !== 'live-stop'; i++) {
    await page.keyboard.press('Tab');
    order.push(
      await page.evaluate(() =>
        document.activeElement!.getAttribute('data-testid'),
      ),
    );
  }
  expect(order.slice(-2)).toEqual(['target-use', 'live-stop']);
  await page.keyboard.press('Enter');
  await expect(state(page)).toHaveText('Stopped');
  await expect(page.getByTestId('target-use')).toBeFocused();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Target');
  await expect.poll(async () => (await voice.tracks()).live).toBe(0);
  await expect(page.getByTestId('live-stop')).toHaveCount(0);
});

test('target sheet: a microphone lost while it is open is said there', async ({ page }) => {
  const voice = await installFakeVoice(page);
  await listen(page);
  await page.getByTestId('target-chip').click();
  await voice.unplug();
  await expect(error(page)).toHaveText(/Microphone lost\s*Reconnect it\./);
  await expect(page.getByTestId('target-use')).toBeFocused();
  await page.getByTestId('target-use').click();
  await expect(state(page)).toHaveText('Stopped');
  await expect(page.getByTestId('live-again')).toBeVisible();
});
