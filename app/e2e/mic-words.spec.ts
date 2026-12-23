// The microphone's words and states outside Live (docs/design/mockups/mic-words.html): "Starting" on the button that was
// pressed, the expected time on the passage page, the way back to a running take, and a message that stays on its page.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

type Slow = { __open: () => void; __asked: number };
/** The microphone is granted when the test says so. */
const slowMic = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as Slow;
    w.__asked = 0;
    const md = navigator.mediaDevices;
    const real = md.getUserMedia.bind(md);
    const gate = new Promise<void>((ok) => (w.__open = ok));
    md.getUserMedia = async (c) => {
      w.__asked++;
      await gate;
      return real(c);
    };
  });
const grant = (page: Page) =>
  page.evaluate(() => (window as unknown as Slow).__open());
const asked = (page: Page) =>
  page.evaluate(() => (window as unknown as Slow).__asked);
const animation = (page: Page, selector: string) =>
  page.locator(selector).evaluate((e) => getComputedStyle(e).animationName);
const axe = async (page: Page) =>
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
const go = (page: Page, hash: string) =>
  page.evaluate((h) => void (location.hash = h), hash);

for (const [width, reduced] of [
  [320, false],
  [390, true],
  [768, false],
  [1280, true],
] as const)
  for (const scheme of ['light', 'dark'] as const)
    test(`Starting at ${width} px, ${scheme}: on the button pressed and on Record, the width and focus held`, async ({ page }) => {
      await page.emulateMedia({
        colorScheme: scheme,
        reducedMotion: reduced ? 'reduce' : 'no-preference',
      });
      await page.setViewportSize({ width, height: 800 });
      await slowMic(page);
      await page.goto('./#/');
      const home = page.getByTestId('start-mic');
      const rec = page.getByTestId('nav-record');
      const w = (await home.boundingBox())!.width;
      await home.press('Enter');
      await expect(home).toHaveAccessibleName('Starting');
      await expect(home).toHaveAttribute('aria-disabled', 'true');
      await expect(home).toBeFocused();
      expect((await home.boundingBox())!.width).toBeGreaterThanOrEqual(w);
      await expect(rec).toHaveAccessibleName('Starting');
      await expect(rec).toHaveAttribute('aria-disabled', 'true');
      await expect(
        page.getByRole('status').filter({ hasText: 'Starting the microphone' }),
      ).toHaveCount(1);
      const look = () =>
        home.evaluate((e) => [
          getComputedStyle(e).backgroundColor,
          getComputedStyle(e).cursor,
        ]);
      await page.waitForTimeout(300); // past the colour transition
      const still = await look();
      expect(still[1]).toBe('default');
      await home.hover({ force: true });
      await page.waitForTimeout(300);
      expect(await look()).toEqual(still);
      const ring = await animation(page, '[data-testid=start-mic]');
      // reduced motion: no ring, the word and the look remain
      if (reduced)
        expect(
          await home.evaluate((e) =>
            parseFloat(getComputedStyle(e).animationDuration),
          ),
        ).toBeLessThan(0.2);
      else expect(ring).toBe('starting');
      await home.press('Enter');
      expect(await asked(page)).toBe(1);
      await axe(page);
      await grant(page);
      await expect(page.getByTestId('focus-close')).toBeVisible();
      await expect(page.getByText('Starting the microphone')).toHaveCount(0);
    });

test('Before you record: Continue says Starting', async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem('vocalotl-storage'));
  await slowMic(page);
  await page.goto('./#/');
  await page.getByTestId('start-mic').click();
  const on = page.getByTestId('first-use-continue');
  await on.click();
  await expect(on).toHaveAccessibleName('Starting');
  await on.click({ force: true });
  expect(await asked(page)).toBe(1);
  await grant(page);
  await expect(on).toHaveCount(0);
});

test('a message about opening the microphone does not follow to another page', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('no', 'NotAllowedError'));
  });
  await page.goto('./#/');
  await page.getByTestId('start-mic').click();
  await expect(page.getByTestId('error')).toHaveText(
    /Microphone blocked\s*Allow it in your browser\./,
  );
  await axe(page);
  await go(page, '#/progress');
  await expect(page.getByTestId('no-sessions')).toBeVisible();
  await expect(page.getByTestId('error')).toHaveCount(0);
});

const toPassage = async (page: Page) => {
  await page.goto('./#/');
  await page.getByTestId('start-mic').click();
  await page.getByRole('button', { name: 'Skip', exact: false }).click();
};

for (const [width, scheme] of [
  [320, 'dark'],
  [390, 'light'],
  [768, 'dark'],
  [1280, 'light'],
] as const)
  test(`led back to a recording at ${width} px: a red ring and "Stop first" for 6 s`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 800 });
    await toPassage(page);
    // before the take: the expected time, and the one name for doing it again
    await expect(page.locator('.time')).toContainText(/about \d:\d\d/);
    await expect(page.getByText('Press Start')).toHaveCount(0);
    await expect(page.getByTestId('read-again')).toHaveAccessibleName('Again');
    await page.getByTestId('start-reading').click();
    const stop = page.getByTestId('stop-reading');
    const ring = () =>
      stop.evaluate((e) => getComputedStyle(e, '::after').borderTopWidth);
    await expect(stop).toBeVisible();
    expect(await ring()).toBe('0px');
    await go(page, '#/live');
    await expect(stop).toBeFocused();
    await expect(page.getByText('Stop first', { exact: true })).toBeVisible();
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: 'Still recording. Stop first.' }),
    ).toHaveCount(1);
    expect(await ring()).toBe('3px');
    await axe(page);
    // a second try starts the 6 s again
    await page.waitForTimeout(4000);
    await go(page, '#/goal');
    await page.waitForTimeout(4000);
    await expect(page.getByText('Stop first', { exact: true })).toBeVisible();
    await expect(page.getByText('Stop first', { exact: true })).toHaveCount(0, {
      timeout: 4000,
    });
    expect(await ring()).toBe('0px');
  });
