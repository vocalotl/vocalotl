// Every status pill of Live agrees with what stands beside it, at every moment: the word, the arrow, the colour, the
// number or marker, and what a screen reader is told. The workers' readings are replaced by fast sweeps.
import { expect, test, type Page } from '@playwright/test';
import { BREATHY, seed } from './support/seed';

/** Pitch glides through all three bands and breathiness through Lower, Usual, Higher and noise (usual is 14 dB). */
const sweep = (page: Page) =>
  page.addInitScript(() => {
    const add = Worker.prototype.addEventListener;
    Worker.prototype.addEventListener = function (
      this: Worker,
      type: string,
      f: (e: unknown) => void,
      o?: boolean,
    ) {
      if (type !== 'message') return add.call(this, type, f, o);
      const swept = (e: MessageEvent) => {
        const m = e.data;
        const s = performance.now() / 1000;
        // fast, and for every third stretch of 4 s held still, so that something is also announced
        const t = Math.floor(s / 4) % 3 === 2 ? Math.floor(s / 4) * 4 : s;
        if (m?.type === 'frames')
          for (const fr of m.frames) {
            fr.f = 200 * Math.pow(2, 0.6 * Math.sin(t * 1.5));
            fr.st = 'ok';
          }
        if (m?.type === 'breath') {
          // 2 s each: lower, usual, to and fro across the edge of usual, higher, too noisy
          const k = Math.floor(s / 2) % 5;
          m.reading = {
            value: [8, 14, 16.6 + Math.sin(s * 20), 20, 14][k],
            too_noisy: k === 4,
            speech_s: 6,
          };
        }
        f(e);
      };
      add.call(this, type, swept as EventListener, o);
    } as Worker['addEventListener'];
  });

/** Look at the card after every change to the page, and collect what disagrees. */
const watch = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __bad: string[]; __seen: string[] };
    w.__bad = [];
    const seen = new Set<string>();
    const q = (id: string) => document.querySelector(`[data-testid="${id}"]`);
    const WORDS: Record<string, [string, string, string]> = {
      // pill word: its arrow, its colour, what a screen reader is told
      Below: ['arrow-down', 'warn', 'Below range'],
      Above: ['arrow-up', 'warn', 'Above range'],
      'In range': ['circle-check', 'ok', 'In range'],
    };
    const look = () => {
      const bad = (what: string) => w.__bad.push(what);
      const number = q('pitch-hz')!.textContent!.trim();
      const pill = q('live-pill');
      const word = pill?.textContent?.trim() ?? '';
      const said = q('live-announce')!.textContent!.trim();
      const chart = document
        .querySelector('[data-testid="live-trace"] svg')!
        .getAttribute('aria-label')!;
      if (pill) {
        seen.add(word);
        const [arrow, colour, long] = WORDS[word];
        if (!pill.querySelector('svg')!.classList.contains(`lucide-${arrow}`))
          bad(`${word}: arrow`);
        if (!pill.classList.contains(colour)) bad(`${word}: colour`);
        const hz = Number(number);
        const fits =
          word === 'Below'
            ? hz < 175
            : word === 'Above'
              ? hz > 230
              : hz >= 175 && hz <= 230;
        if (!fits) bad(`${word} beside ${number}`);
        if (!chart.includes(`Now ${number} hertz. ${long}.`))
          bad(`${word} ${number}: chart says ${chart}`);
        if (said && said !== long) bad(`${word}: announced ${said}`);
        if (said) seen.add(`said ${said}`);
      } else if (/range|start/i.test(said)) bad(`no pill: announced ${said}`);

      const lane = document.querySelector('[data-testid="lane-breathiness"]');
      const b = q('lane-pill-breathiness')?.textContent?.trim() ?? '';
      const label = lane!
        .querySelector('svg[role=img]')!
        .getAttribute('aria-label')!;
      const mark = lane!.querySelector('svg[role=img] path');
      if (
        label !==
        (b ? `Breathiness: ${b.toLowerCase()}` : 'Breathiness, no reading')
      )
        bad(`breathiness ${b}: label ${label}`);
      if (b) seen.add(b);
      if (!['Lower', 'Usual', 'Higher'].includes(b)) {
        if (mark) bad(`breathiness ${b}: a marker`);
        return;
      }
      const at = Number(/^M([\d.]+)/.exec(mark!.getAttribute('d')!)![1]);
      const usual = lane!.querySelector('svg[role=img] rect.usual')!;
      const lo = Number(usual.getAttribute('x'));
      const hi = lo + Number(usual.getAttribute('width'));
      const where =
        at < lo - 0.01 ? 'Lower' : at > hi + 0.01 ? 'Higher' : 'Usual';
      if (where !== b) bad(`breathiness ${b}: marker is ${where}`);
    };
    new MutationObserver(() => {
      look();
      w.__seen = [...seen];
    }).observe(document.querySelector('main')!, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  });

test('over fast sweeps, word, arrow, colour, number, marker and spoken status never disagree', async ({ page }) => {
  await sweep(page);
  await seed(page, BREATHY);
  await page.goto('./#/live');
  await expect(page.getByTestId('target-chip')).toHaveAccessibleName(
    'Target: Feminine. Change',
  );
  await watch(page);
  await page.getByTestId('live-start').click();
  await page.waitForTimeout(30_000);
  const { bad, seen } = await page.evaluate(() => {
    const w = window as unknown as { __bad: string[]; __seen: string[] };
    return { bad: [...new Set(w.__bad)], seen: w.__seen };
  });
  expect(bad.slice(0, 10)).toEqual([]);
  for (const word of [
    'Below',
    'In range',
    'Above',
    'Lower',
    'Usual',
    'Higher',
    'Too noisy',
  ])
    expect(seen).toContain(word);
  expect(seen.some((s) => s.startsWith('said '))).toBe(true);
});

/** A held tone at `__hz`, or nothing at all while it is 0. */
const hold = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __hz: number };
    w.__hz = 200;
    const add = Worker.prototype.addEventListener;
    Worker.prototype.addEventListener = function (
      this: Worker,
      type: string,
      f: (e: unknown) => void,
      o?: boolean,
    ) {
      if (type !== 'message') return add.call(this, type, f, o);
      const held = (e: MessageEvent) => {
        if (e.data?.type === 'frames')
          for (const fr of e.data.frames) {
            fr.f = w.__hz;
            fr.st = w.__hz ? 'ok' : 'gap';
          }
        f(e);
      };
      add.call(this, type, held as EventListener, o);
    } as Worker['addEventListener'];
  });

/** Every word of the card that names a status, at each change to the page from now on. */
const collect = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __seen: string[] };
    w.__seen = [];
    const text = (id: string) =>
      document.querySelector(`[data-testid="${id}"]`)?.textContent?.trim();
    const look = () => {
      const pill = text('live-pill');
      const said = text('live-announce');
      const chart = document
        .querySelector('[data-testid="live-trace"] svg')
        ?.getAttribute('aria-label');
      if (pill) w.__seen.push(`pill ${pill}`);
      if (said) w.__seen.push(`said ${said}`);
      if (chart) w.__seen.push(`chart ${chart}`);
    };
    new MutationObserver(look).observe(document.querySelector('main')!, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  });
const seen = (page: Page) =>
  page.evaluate(() => (window as unknown as { __seen: string[] }).__seen);
const setHz = (page: Page, hz: number) =>
  page.evaluate((v) => ((window as unknown as { __hz: number }).__hz = v), hz);

async function retarget(page: Page, id: string) {
  await page.getByTestId('target-chip').click();
  await page.getByTestId(`target-${id}`).click();
  await collect(page);
  await page.getByTestId('target-use').click();
}

test('a new target, silence and a stop leave no verdict of the old moment', async ({ page }) => {
  await hold(page);
  await seed(page, BREATHY);
  await page.goto('./#/live');
  await expect(page.getByTestId('target-chip')).toHaveAccessibleName(
    'Target: Feminine. Change',
  );
  const chart = page.getByTestId('live-trace').locator('svg').first();
  const said = page.getByTestId('live-announce');
  await page.getByTestId('live-start').click();
  await expect(said).toHaveText('In range', { timeout: 20_000 });

  await retarget(page, 'masc');
  await expect(page.getByTestId('live-pill')).toHaveText('Above');
  await expect(said).toHaveText('Above range', { timeout: 20_000 });
  expect((await seen(page)).filter((s) => s.includes('In range'))).toEqual([]);

  await setHz(page, 0);
  await expect(chart).toHaveAttribute('aria-label', /No voice now\./, {
    timeout: 20_000,
  });
  await retarget(page, 'fem');
  await page.waitForTimeout(1000);
  expect(
    (await seen(page)).filter((s) => /range|Above|Below|Now /.test(s)),
  ).toEqual([]);

  await setHz(page, 200);
  await expect(page.getByTestId('live-pill')).toHaveText('In range');
  await setHz(page, 0);
  await expect(chart).toHaveAttribute('aria-label', /No voice now\./, {
    timeout: 20_000,
  });
  await page.getByTestId('live-stop').click();
  await expect(chart).not.toHaveAttribute(
    'aria-label',
    /Now \d|in range|above|below/i,
  );

  await setHz(page, 200);
  await collect(page);
  await page.getByTestId('live-again').click();
  await expect(chart).toHaveAttribute(
    'aria-label',
    /Now 200 hertz\. In range\./,
  );
  expect((await seen(page)).filter((s) => /Above|Below/.test(s))).toEqual([]);
});
