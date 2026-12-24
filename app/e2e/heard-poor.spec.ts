// A recording too noisy, or with too few clear vowels, for a Heard-as estimate: the result card, Cues and evidence and
// your own row on the Map say which, in the layout of "No high sounds" (heard-band.spec.ts). Also a damaged saved session.
// Text at the browser's size and at 200 %. HEARD_SHOTS=<dir> also writes screenshots.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openMap, SESSION, start } from './support/heardSeed';

const CASES = [
  {
    kind: 'noise',
    title: 'Too noisy',
    sentence: 'Too much background noise to estimate this.',
    passage: { snrDb: 14 },
    // the sound check's own figure differs: the row shows the one that decided
    checks: {
      snr_db: 8,
      findings: [{ id: 'noise', status: 'suspect', value: 8, detail: '' }],
    },
    flagged: ['Noise14 dB'],
  },
  {
    kind: 'vowels',
    title: 'Few vowels',
    sentence: 'Too few clear vowels to estimate this. Read a longer text.',
    passage: { vowelTokens: 9 },
    flagged: ['Clear vowels9'],
  },
  {
    kind: 'noise',
    name: 'noise and vowels',
    title: 'Too noisy',
    sentence: 'Too much background noise to estimate this.',
    passage: { snrDb: 17, vowelTokens: 15 },
    flagged: ['Noise17 dB', 'Clear vowels15'],
  },
] as const;

const poor = (passage: object, checks: object = {}) => ({
  ...SESSION,
  result: {
    ...SESSION.result,
    checks: { ...SESSION.result.checks, ...checks },
    passage: { ...SESSION.result.passage, ...passage },
    // one count, kept in both places
    cues: {
      ...SESSION.result.cues,
      ...('vowelTokens' in passage ? { vowelTokens: passage.vowelTokens } : {}),
    },
  },
});

async function sound(page: Page, what: string) {
  await page.waitForTimeout(450);
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(over, `${what}: horizontal overflow`).toBeLessThanOrEqual(0);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(
    axe.violations.map((x) => `${x.id}: ${x.nodes[0]?.target}`),
    what,
  ).toEqual([]);
}

async function shot(page: Page, name: string, on: string) {
  const dir = process.env.HEARD_SHOTS;
  if (!dir) return;
  await page.getByTestId(on).first().screenshot({ path: `${dir}/${name}.png` });
}

async function textSize(page: Page, scale: number) {
  await page.addInitScript((scale) => {
    const set = () => {
      const s = document.documentElement?.style;
      if (s) s.fontSize = `${scale}%`;
    };
    set();
    document.addEventListener('DOMContentLoaded', set);
  }, scale);
}

for (const width of [320, 390])
  for (const scheme of ['light', 'dark'] as const)
    for (const scale of [100, 200])
      for (const c of CASES)
        test(`no estimate, ${'name' in c ? c.name : c.kind}, at ${width} px, ${scheme}, text ${scale} %`, async ({ page }) => {
          await page.emulateMedia({
            colorScheme: scheme,
            reducedMotion: 'reduce',
          });
          await page.setViewportSize({ width, height: 780 });
          await textSize(page, scale);
          const tag = `${'name' in c ? 'both' : c.kind}-${width}-${scheme}-${scale}`;
          await start(
            page,
            'on',
            poor(c.passage, 'checks' in c ? c.checks : {}),
          );

          await page.goto('about:blank');
          await page.goto(`./#/session/${SESSION.id}`);
          const card = page.getByTestId('perception-card');
          await expect(card.getByTestId('perception-answer')).toHaveText(
            c.title,
          );
          await expect(card).toContainText(c.sentence);
          await expect(
            card
              .getByRole('list', { name: 'What was checked' })
              .locator('.bad'),
          ).toHaveText(
            c.flagged.map((t) => new RegExp(t.replace(/(\d)/, '\\s*$1'))),
          );
          await expect(card.getByTestId('heard-range')).toHaveCount(0);
          await expect(card.getByTestId('perception-cue')).toHaveCount(0);
          await shot(page, `result-${tag}`, 'perception-card');
          await sound(page, `result ${tag}`);

          await page.goto(`./#/perception?session=${SESSION.id}`);
          const why = page.getByTestId(`perception-${c.kind}`);
          await expect(why).toContainText(c.sentence);
          await expect(page.getByTestId('heard-range')).toHaveCount(0);
          await shot(page, `why-${tag}`, `perception-${c.kind}`);
          await sound(page, `why ${tag}`);

          await openMap(page);
          await page.getByRole('button', { name: 'List', exact: true }).click();
          const you = page.getByTestId('list-you');
          await expect(you.getByTestId(`you-${c.kind}`)).toHaveText(c.title);
          await expect(you).toContainText(c.sentence);
          await expect(you.getByTestId('heard-range')).toHaveCount(0);
          await shot(page, `map-${tag}`, 'list-you');
          await sound(page, `map ${tag}`);
        });

for (const scheme of ['light', 'dark'] as const)
  test(`a damaged saved session is said so and can be deleted, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 780 });
    await start(page, 'on');
    // as an earlier version would have left it: no record of what the recording check rejects
    await page.evaluate(async () => {
      const open = indexedDB.open('vocalotl');
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        open.onsuccess = () => ok(open.result);
        open.onerror = () => fail(open.error);
      });
      const tx = db.transaction('sessions', 'readwrite');
      const store = tx.objectStore('sessions');
      const get = store.get('heard1');
      get.onsuccess = () => {
        delete get.result.result.quality;
        store.put(get.result);
      };
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    });
    await page.goto('about:blank');
    await page.goto('./#/settings');
    await expect(page.getByTestId('damaged')).toHaveText(
      'A saved item is damaged.',
    );
    const dir = process.env.HEARD_SHOTS;
    if (dir)
      await page
        .locator('#del')
        .screenshot({ path: `${dir}/damaged-320-${scheme}.png` });
    await sound(page, 'settings');
    await page.getByTestId('delete-everything').click();
    await expect(page.getByTestId('confirm-wipe')).toContainText('1 session');
  });
