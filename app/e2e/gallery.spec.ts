import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  CONTROL,
  deadHovers,
  force,
  openGallery,
  openScreen,
  OVERLAYS,
  SCREENS,
  textSize,
} from './support/gallery';
import { seed } from './support/seed';

// The component gallery (#/gallery) is a development tool: it is not in the production build, so these tests run
// against the dev server (Playwright project "dev"). The production build must show Home instead (privacy.spec.ts).

async function axe(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return r.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`,
  );
}

test('the sidebar background spans the whole page on a long page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 500 });
  await openGallery(page);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const nav = await page.locator('.app > .sidebar').boundingBox();
  expect(nav!.y).toBeCloseTo(0, 0);
  expect(nav!.height).toBeCloseTo(500, 0);
  const cell = await page.evaluate(() => {
    const app = document.querySelector('.app')!;
    const s = getComputedStyle(app, '::before');
    return { bg: s.backgroundColor, h: app.getBoundingClientRect().height };
  });
  expect(cell.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect(cell.h).toBeGreaterThan(900);
});

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [320, 390, 800, 1440])
    test(`axe: no WCAG A/AA violations at ${width} px, ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme: scheme });
      await openGallery(page);
      expect(await axe(page)).toEqual([]);
    });

  test(`axe: no violations at 320 px with text at 200 %, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ colorScheme: scheme });
    await openGallery(page);
    await textSize(page, 200);
    expect(await axe(page)).toEqual([]);
  });

  test(`axe: no violations under the pointer or while pressed, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await openGallery(page);
    for (const state of ['hover', 'active'] as const) {
      await force(page, `.gallery :is(${CONTROL})`, state);
      expect(await axe(page), state).toEqual([]);
    }
  });

  test(`axe: no violations in what opens, 320 px, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await openGallery(page);
    for (const o of OVERLAYS) {
      await o.open(page);
      expect(await axe(page), o.name).toEqual([]);
      await o.close(page);
    }
  });
}

test('only what can be used answers the pointer', async ({ page }) => {
  await openGallery(page);
  expect(await deadHovers(page)).toEqual([]);
  await seed(page);
  // Live still has a rule that takes the lift off its cards; it goes with step 5 (docs/design/components.md)
  const { live: _, ...screens } = SCREENS;
  for (const [name, hash] of Object.entries(screens)) {
    await openScreen(page, hash);
    expect.soft(await deadHovers(page), name).toEqual([]);
  }
});

test('an icon beside words grows with the text', async ({ page }) => {
  await openGallery(page);
  const beside =
    '.badge:not([data-icon]) > svg.lucide, .btn[data-button-root]:not(.record) > svg.lucide, .textlink > svg.lucide, ' +
    '.notice .ico > svg.lucide, .chip > svg.lucide, .tile > svg.lucide, ' +
    '.card-head > .ico > svg.lucide, .seg button > svg.lucide, .icontext > svg.lucide';
  const widths = () =>
    page
      .locator(`.gallery :is(${beside})`)
      .evaluateAll((all) => all.map((e) => e.getBoundingClientRect().width));
  const usual = await widths();
  expect(usual.length).toBeGreaterThan(30);
  const tiles = () =>
    page
      .locator('.gallery .tile')
      .evaluateAll((all) => all.map((e) => e.getBoundingClientRect().width));
  expect(await tiles()).toContain(44);
  expect(await tiles()).toContain(36);
  await textSize(page, 200);
  await expect.poll(widths).toEqual(usual.map((w) => w * 2));
  expect(await tiles()).toContain(64);
  expect(await tiles()).toContain(56);
});

test('an icon in a menu grows with the text', async ({ page }) => {
  await openGallery(page);
  const menu = OVERLAYS.find((o) => o.name === 'menu')!;
  await menu.open(page);
  const widths = () =>
    page
      .locator('.menu-item > svg.lucide')
      .evaluateAll((all) => all.map((e) => e.getBoundingClientRect().width));
  await expect.poll(async () => (await widths())[0]).toBe(16);
  const usual = await widths();
  await textSize(page, 200);
  await expect.poll(widths).toEqual(usual.map((w) => w * 2));
});

test('no primitive is wider than a 320 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openGallery(page);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.gallery *')]
      .filter(
        (e) =>
          !e.closest('.frame.side, .sr-only') &&
          e.getBoundingClientRect().right > innerWidth,
      )
      .map((e) => e.className || e.tagName),
  );
  expect(wide).toEqual([]);
});
