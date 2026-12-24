import { expect, test, type Page } from '@playwright/test';
import {
  CONTROL,
  force,
  openGallery,
  openScreen,
  OVERLAYS,
  SCREENS,
  textSize,
} from './support/gallery';
import { goalOf, seed, setGoal, SIX } from './support/seed';

// Pictures of the gallery and of every screen, to see whether a change moved a pixel. They are compared on one machine,
// before and after, and are never committed; without VISUAL_DIR nothing here runs. In app/:
//   VISUAL_DIR=/tmp/before npx playwright test visual --update-snapshots      on the state before
//   VISUAL_DIR=/tmp/before npx playwright test visual                         on the change; the report shows each difference
test.skip(!process.env.VISUAL_DIR, 'needs VISUAL_DIR');

const NOW = Date.parse('2026-12-01T12:00:00Z'); // the dates on the screens stand still

const VIEWS = [
  { width: 320, scheme: 'light', text: 100 },
  { width: 320, scheme: 'dark', text: 200 },
  { width: 1280, scheme: 'dark', text: 100 },
  { width: 1280, scheme: 'light', text: 200 },
] as const;
type View = (typeof VIEWS)[number];

async function look(page: Page, view: View) {
  await page.setViewportSize({ width: view.width, height: 900 });
  await page.emulateMedia({
    colorScheme: view.scheme,
    reducedMotion: 'reduce',
  });
}
async function shot(page: Page, name: string, view: View, fullPage = true) {
  await textSize(page, view.text);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500); // the charts and textSize.ts answer a size a few frames later
  await expect
    .soft(page)
    .toHaveScreenshot(`${name}-${view.width}-${view.scheme}-${view.text}.png`, {
      fullPage,
      threshold: 0,
      maxDiffPixels: 0,
      timeout: 20_000,
    });
}

for (const view of VIEWS) {
  const at = `${view.width} px, ${view.scheme}, text ${view.text} %`;

  test(`the gallery at ${at}`, async ({ page }) => {
    await look(page, view);
    await openGallery(page);
    await shot(page, 'gallery', view);
    for (const state of ['hover', 'active', 'focus-visible'] as const) {
      await force(page, `.gallery :is(${CONTROL})`, state);
      await shot(page, `gallery-${state}`, view);
    }
    await force(page, `.gallery :is(${CONTROL})`);
    for (const o of OVERLAYS) {
      await o.open(page);
      await shot(page, `gallery-${o.name}`, view, false);
      await o.close(page);
    }
  });

  test(`the screens at ${at}`, async ({ page }) => {
    await look(page, view);
    await page.clock.setFixedTime(NOW);
    await seed(page, SIX, NOW);
    await setGoal(
      page,
      goalOf('mix', {
        f0: { o: 'target', lo: 185, hi: 215 },
        sc: { o: 'raise' },
      }),
    );
    for (const [name, hash] of Object.entries(SCREENS)) {
      await openScreen(page, hash);
      await shot(page, name, view);
    }
  });
}
