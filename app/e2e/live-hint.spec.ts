// The chart's "speak" hint meets no label and no target line, whatever the target, the width and the letters; with a
// guide on it is left out, as the guide says what to do.
import { expect, test, type Page } from '@playwright/test';
import { seed } from './support/seed';

const HINT = 'Speak and your pitch appears';
const PICKS = ['masc', 'andro', 'fem', 'none'];
const AIMS = ['raise', 'lower', 'keep', 'range'];

/** Every label box and target line the hint meets. */
const met = (page: Page) =>
  page.evaluate((hint) => {
    const svg = document.querySelector('[data-testid=live-trace] svg')!;
    const texts = [...svg.querySelectorAll('text')];
    const own = [...svg.querySelectorAll('text.say')];
    if (own.map((t) => t.textContent!.trim()).join(' ') !== hint)
      return ['not the hint'];
    if (getComputedStyle(own[0]).visibility !== 'visible') return ['not shown'];
    const lines = own.map((t) => t.getBoundingClientRect());
    const plot = svg.getBoundingClientRect();
    const others = [
      ...texts
        .filter((t) => !own.includes(t))
        .map((t) => [t.textContent!, t.getBoundingClientRect()] as const),
      ...[...svg.querySelectorAll('line, rect')]
        .filter((e) => getComputedStyle(e).stroke !== 'none')
        .flatMap((e) => {
          const b = e.getBoundingClientRect();
          return (e.tagName === 'line' ? [b.top] : [b.top, b.bottom]).map((y) =>
            ['a line', new DOMRect(b.left, y - 0.5, b.width, 1)] as const,
          );
        }),
    ];
    return lines.flatMap((a) =>
      a.right > plot.right + 0.5 || a.left < plot.left
        ? ['out of the plot']
        : others
            .filter(
              ([, b]) =>
                a.left < b.right &&
                b.left < a.right &&
                a.top < b.bottom &&
                b.top < a.bottom,
            )
            .map(([name]) => name),
    );
  }, HINT);

for (const width of [320, 390])
  for (const scale of [100, 200])
    for (const font of ['app', 'wide'] as const)
      test(`the hint at ${width} px, ${scale} %, ${font} font, meets no label or line`, async ({ page }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height: 800 });
        await page.addInitScript(
          ({ scale, wide }) => {
            const set = () => {
              const s = document.documentElement?.style;
              if (!s) return;
              s.fontSize = `${scale}%`;
              if (wide)
                for (const v of ['--font-sans', '--font-display'])
                  s.setProperty(v, '"DejaVu Sans"');
            };
            set();
            document.addEventListener('DOMContentLoaded', set);
          },
          { scale, wide: font === 'wide' },
        );
        await page.goto('./#/');
        await seed(page);
        await page.goto('./#/live');
        const hint = page.getByTestId('live-trace').getByText(HINT);
        const use = async (pick: string, aim?: string) => {
          await page.getByTestId('target-chip').click();
          await page.getByTestId(`target-${pick}`).click();
          if (aim) await page.getByTestId(`aim-${aim}`).click();
          await page.getByTestId('target-use').click();
        };
        const clear = async (what: string) => {
          await expect.poll(() => met(page), { message: what }).toEqual([]);
          // the choices stay open until the button is pressed again
          await page.getByTestId('guide-btn').click();
          for (const guide of ['glide', 'hold']) {
            await page.getByTestId(`guide-${guide}`).click();
            await expect(page.locator(`[data-guide=${guide}]`)).toHaveCount(1);
            await expect(hint, `${what}, ${guide}`).toHaveCount(0);
          }
          await page.getByTestId('guide-hold').click();
          // a click elsewhere closes the choices: at large text they lie over their button
          await page.getByRole('heading', { name: 'Live' }).click();
          await expect(hint).toBeVisible();
        };
        await clear('the first target');
        for (const pick of PICKS) {
          await use(pick);
          await clear(pick);
        }
        for (const aim of AIMS) {
          await use('custom', aim);
          await clear(`custom ${aim}`);
        }
      });
