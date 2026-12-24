// The selected voice is never covered by what shows its numbers: the phone sheet, or the side panel on the medium layout.
// By link, by tap and by keyboard.
import { expect, test, type Page } from '@playwright/test';
import { openMap, start } from './support/heardSeed';

const SIZES = [
  [390, 780],
  [390, 664],
  [360, 740],
  [320, 568],
  [768, 1024],
] as const;

/** A voice with a clip, far from every other and from the edges, so that a tap on it picks it alone. */
const lone = (page: Page) =>
  page.evaluate(async () => {
    const r = await (await fetch('./data/voices.json')).json();
    const unit = (a: number[]) => {
      const lo = Math.min(...a);
      const span = Math.max(...a) - lo;
      return a.map((v) => (v - lo) / span);
    };
    const x = unit(r.values.f0_med);
    const y = unit(r.values.ln_s);
    let best = { i: -1, d: 0 };
    for (let i = 0; i < r.n; i++) {
      if (
        !r.clip[i] ||
        x[i] < 0.25 ||
        x[i] > 0.75 ||
        y[i] < 0.25 ||
        y[i] > 0.75
      )
        continue;
      let d = Infinity;
      for (let j = 0; j < r.n; j++)
        if (j !== i) d = Math.min(d, Math.hypot(x[i] - x[j], y[i] - y[j]));
      if (d > best.d) best = { i, d };
    }
    return r.clip[best.i] as string;
  });

/** Where the selected mark, the header's lower edge and the inspector are, once the page has settled. */
async function places(page: Page) {
  await page.waitForTimeout(600); // the sheet's entrance and the plot's move
  return page.evaluate(() => {
    const m = document
      .querySelector('[data-testid="selected-mark"] circle')!
      .getBoundingClientRect();
    const i = document.querySelector<HTMLElement>('[data-testid="inspector"]')!;
    const plot = document
      .querySelector('[data-testid="plot"]')!
      .getBoundingClientRect();
    return {
      // in the plot: what lies above it may change height
      inPlot: [m.x + m.width / 2 - plot.x, m.y + m.height / 2 - plot.y],
      x: m.x + m.width / 2,
      y: m.y + m.height / 2,
      top: m.top,
      bottom: m.bottom,
      right: m.right,
      header:
        document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0,
      // layout positions of the fixed inspector
      sheetTop: i.offsetTop,
      panelLeft: i.offsetLeft,
      phone: window.innerWidth < 640,
      height: window.innerHeight,
      scrollY: window.scrollY,
    };
  });
}

async function uncovered(page: Page, what: string) {
  const p = await places(page);
  const faults: string[] = [];
  if (p.phone && p.bottom > p.sheetTop) faults.push('under the sheet');
  if (p.phone && p.top < p.header) faults.push('under the header');
  if (!p.phone && p.right > p.panelLeft) faults.push('under the panel');
  if (p.top < 0 || p.bottom > p.height) faults.push('off the screen');
  expect(faults, `${what} ${JSON.stringify(p)}`).toEqual([]);
  return p;
}

for (const [width, height] of SIZES)
  test(`the selected voice is not covered at ${width}x${height}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await start(page, 'on'); // your bar too: the tallest sheet
    const clip = await lone(page);

    await openMap(page, `?voice=${clip}`);
    const linked = await uncovered(page, 'link');
    // a phone page that had to scroll leaves the mark midway between the header and the sheet
    if (linked.phone && linked.scrollY > 0)
      expect(
        Math.abs(linked.y - (linked.header + linked.sheetTop) / 2),
        JSON.stringify(linked),
      ).toBeLessThan(20); // your bar may join the sheet after the scroll

    // tap the same dot where it is low in the plot
    await page.getByRole('button', { name: 'Close' }).click();
    const at = await page.evaluate(([dx, dy]) => {
      const plot = () =>
        document.querySelector('[data-testid="plot"]')!.getBoundingClientRect();
      const onPage = plot().y + window.scrollY + dy;
      window.scrollTo(0, Math.max(0, onPage - (window.innerHeight - 96)));
      return [plot().x + dx, plot().y + dy];
    }, linked.inPlot);
    await page.mouse.click(at[0], at[1]);
    await expect(page.getByTestId('inspector')).toContainText('Heard as');
    await uncovered(page, 'tap');

    await openMap(page);
    await page.getByTestId('plot').focus();
    for (let n = 0; n < 4; n++) {
      await page.keyboard.press('Shift+ArrowRight');
      await uncovered(page, `keyboard step ${n + 1}`);
    }
    // from further down the page, too
    await page.evaluate(() => window.scrollTo(0, 1e5));
    await page.keyboard.press('Shift+ArrowLeft');
    await uncovered(page, 'keyboard, scrolled down');
  });

test('a voice tapped in view leaves the page where it is', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 1000 }); // room above the sheet
  await start(page, 'on');
  await openMap(page, `?voice=${await lone(page)}`);
  const linked = await places(page);
  await page.getByRole('button', { name: 'Close' }).click();
  // move the voice up, well above where the sheet will be
  await page.getByTestId('plot').focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollTo(0, 0));
  const plot = (await page.getByTestId('plot').boundingBox())!;
  await page.mouse.click(
    plot.x + linked.inPlot[0],
    plot.y + linked.inPlot[1] - 80,
  );
  await expect(page.getByTestId('inspector')).toContainText('Heard as');
  const p = await uncovered(page, 'tap in view');
  expect(p.scrollY).toBe(0);
});
