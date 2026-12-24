// The bottom navigation with large text: five equal tabs in one row. When their words do not fit, only the current page
// is written out; every tab keeps its name and stays large enough to tap.
import { expect, test, type Page } from '@playwright/test';

const NAMES = ['Home', 'Progress', 'Record', 'Map', 'Live'];

async function tabs(page: Page, width: number, percent: number, hash: string) {
  await page.setViewportSize({ width, height: 780 });
  await page.goto(`./${hash}`);
  const bar = page.getByRole('navigation', { name: 'Main (mobile)' });
  await expect(bar).toBeVisible();
  await page.evaluate(
    (p) => (document.documentElement.style.fontSize = `${p}%`),
    percent,
  );
  await page.waitForTimeout(300);
  return bar.evaluate((nav) => {
    const tabs = [...nav.querySelectorAll('.tab')].map((t) => {
      const r = t.getBoundingClientRect();
      // the words that can be seen: not those kept for screen readers
      const walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
      const words: DOMRect[] = [];
      let written = '';
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const el = n.parentElement!;
        if (!n.textContent!.trim()) continue;
        if (getComputedStyle(el).clipPath === 'inset(50%)') continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        words.push(...range.getClientRects());
        written += n.textContent!.trim();
      }
      return {
        box: [r.left, r.top, r.right, r.bottom],
        texts: words.map((w) => [w.left, w.top, w.right, w.bottom]),
        top: r.top,
        width: r.width,
        height: r.height,
        written,
        words: words.map((w) => [w.left, w.right]),
      };
    });
    return { tabs, height: nav.getBoundingClientRect().height };
  });
}

for (const width of [320, 390])
  for (const [hash, current] of [
    ['#/', 'Home'],
    ['#/progress', 'Progress'],
    ['#/map', 'Map'],
  ])
    test(`text at 200 % at ${width} px on ${current}: one row, only this page written`, async ({ page }) => {
      const bar = await tabs(page, width, 200, hash);
      expect(new Set(bar.tabs.map((t) => Math.round(t.top))).size).toBe(1);
      const widths = bar.tabs.map((t) => t.width);
      expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);
      for (const t of bar.tabs) {
        expect(Math.min(t.width, t.height)).toBeGreaterThanOrEqual(44);
        for (const [left, right] of t.words) {
          expect(left).toBeGreaterThanOrEqual(0);
          expect(right).toBeLessThanOrEqual(width);
        }
      }
      expect(bar.tabs.map((t) => t.written).filter(Boolean)).toEqual([current]);
      // the word may be wider than its tab: it takes nothing from what the others can be tapped on
      for (const [i, t] of bar.tabs.entries())
        for (const [left, top, right, bottom] of t.texts)
          for (const [j, o] of bar.tabs.entries())
            if (i !== j)
              expect(
                Math.min(right, o.box[2]) - Math.max(left, o.box[0]) > 1 &&
                  Math.min(bottom, o.box[3]) - Math.max(top, o.box[1]) > 1,
              ).toBe(false);
      expect(bar.height).toBeLessThan(100);
      const nav = page.getByRole('navigation', { name: 'Main (mobile)' });
      for (const name of NAMES)
        await expect(
          nav.getByRole(name === 'Record' ? 'button' : 'link', {
            name,
            exact: true,
          }),
        ).toBeVisible();
    });

for (const width of [320, 390])
  test(`text at 100 % at ${width} px: every tab is written out`, async ({ page }) => {
    const bar = await tabs(page, width, 100, '#/');
    expect(bar.tabs.map((t) => t.written)).toEqual(NAMES);
  });
