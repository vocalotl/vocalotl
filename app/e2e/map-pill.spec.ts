// The session page's small map: the date beside your diamond lies inside the plot wherever your voice is, and "Explore
// map" stays on one line with its arrow.
import { expect, test } from '@playwright/test';
import { SESSION, start } from './support/heardSeed';

// far beyond the comparison voices, so the diamond lies at that edge of the plot
const EDGES = {
  right: { f0MedianHz: 460 },
  left: { f0MedianHz: 55 },
  top: { scale: 1.36 },
  bottom: { scale: 0.74 },
  'top right': { f0MedianHz: 460, scale: 1.36 },
  'bottom right': { f0MedianHz: 460, scale: 0.74 },
};
const session = (edge: { f0MedianHz?: number; scale?: number }) => {
  const f0 = edge.f0MedianHz ?? SESSION.result.cues.f0MedianHz;
  const scale = edge.scale ?? SESSION.result.cues.scale;
  return {
    ...SESSION,
    result: {
      ...SESSION.result,
      cues: {
        ...SESSION.result.cues,
        f0MedianHz: f0,
        f0MedianCi: [f0 * 0.97, f0 * 1.03],
        scale,
        scaleCi: [scale * 0.98, scale * 1.02],
      },
    },
  };
};

for (const width of [320, 390])
  for (const text of [100, 200])
    for (const [name, edge] of Object.entries(EDGES))
      test(`small map at ${width} px, text ${text} %, voice at the ${name}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        // as a user's own setting is: there before anything is styled
        await page.addInitScript((size) => {
          const set = () => {
            const s = document.documentElement?.style;
            if (s) s.fontSize = `${size}%`;
          };
          set();
          document.addEventListener('DOMContentLoaded', set);
        }, text);
        await start(page, 'on', session(edge));
        await page.goto(`./#/session/${SESSION.id}`);
        const link = page.getByTestId('explore-map');
        const words = page.getByTestId('you-words').locator('rect');
        await words.scrollIntoViewIfNeeded();
        const plot = (await page.getByTestId('plot').boundingBox())!;
        const pill = (await words.boundingBox())!;
        expect(pill.x).toBeGreaterThanOrEqual(plot.x);
        expect(pill.x + pill.width).toBeLessThanOrEqual(plot.x + plot.width);
        expect(pill.y).toBeGreaterThanOrEqual(plot.y);
        expect(pill.y + pill.height).toBeLessThanOrEqual(plot.y + plot.height);
        const oneLine = await link.evaluate((a) => {
          const range = document.createRange();
          range.selectNodeContents(
            [...a.childNodes].find((n) => n.textContent!.includes('Explore'))!,
          );
          const text = range.getClientRects();
          const arrow = a.querySelector('svg')!.getBoundingClientRect();
          const mid = arrow.y + arrow.height / 2;
          return text.length === 1 && mid > text[0].top && mid < text[0].bottom;
        });
        expect(oneLine, '"Explore map" and its arrow on one line').toBe(true);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
        ).toBeLessThanOrEqual(0);
      });
