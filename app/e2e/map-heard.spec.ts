// Heard-as on the map (docs/design/map-heard.md): inspector or sheet, list, "Heard in between", your own card, and all of
// it gone once the estimate is hidden. 320, 390 and 1280 px, light and dark: no overflow, keyboard reachable, axe.
// HEARD_SHOTS=<dir> also writes screenshots.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test.use({ deviceScaleFactor: 2 });

const cases = (
  JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/lib/m3_parity.fixture.json'), 'utf8')) as {
    cases: { values: Record<string, number | null>; v_ln_s: number; p_true: number; less_certain: boolean }[];
  }
).cases;
const c = cases.find(
  (x) => !x.less_certain && x.p_true > 0.68 && x.p_true < 0.85 && Object.values(x.values).every((v) => v !== null),
)!;
const v = c.values as Record<string, number>;
const hz = (st: number) => 100 * 2 ** (st / 12);
const scale = Math.exp(v.ln_s);
const SESSION = {
  id: 'heard1',
  createdAt: '2026-12-20T10:00:00Z',
  source: 'file',
  device: { userAgent: 'seed', sampleRate: 16000 },
  appVersion: 'test',
  result: {
    cues: {
      f0MedianHz: hz(v.f0_med),
      f0MedianCi: [hz(v.f0_med) * 0.97, hz(v.f0_med) * 1.03],
      f0P90Hz: hz(v.f0_p90),
      f0SdSt: v.f0_sd,
      f0VoicedSeconds: 25,
      scale,
      scaleCi: [scale * 0.97, scale * 1.03],
      ceilingHz: 5000,
      vowelTokens: 50,
      f2NormMedian: v.f2n,
      sPeakHzMedian: Math.exp(v.ln_speak),
      vowelDispersion: v.vdisp,
    },
    passage: { durationS: 47, wordsInScript: 100, wordsFound: 100, garbageFrac: 0, creakFrac: 0, vowelConfMean: 0.9, vowelIntervals: 60, vowelTokens: 50, snrDb: 31, clipFrac: 0 },
    checks: { peak_db: -18, clip_frac: 0, snr_db: 31, findings: [] },
    flags: [],
  },
};

async function start(page: Page, setting: 'on' | 'off') {
  await page.goto('./');
  await page.evaluate(
    async ({ s, setting }) => {
      localStorage.setItem('vocalotl-perception', setting);
      const open = indexedDB.open('vocalotl', 2);
      open.onupgradeneeded = () => {
        const d = open.result;
        if (!d.objectStoreNames.contains('sessions'))
          d.createObjectStore('sessions', { keyPath: 'id' }).createIndex('by-date', 'createdAt');
        if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio', { keyPath: 'id' });
      };
      const db: IDBDatabase = await new Promise((res, rej) => {
        open.onsuccess = () => res(open.result);
        open.onerror = () => rej(open.error);
      });
      await new Promise<void>((res, rej) => {
        const tx = db.transaction('sessions', 'readwrite');
        tx.objectStore('sessions').put(s);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
      db.close();
    },
    { s: SESSION, setting },
  );
}

/** A voice of the real table: one with a three-band span, or a less certain one. */
async function voice(page: Page, kind: 'range' | 'less') {
  return page.evaluate(async (kind) => {
    const r = await (await fetch('./data/reference.json')).json();
    const i = (r.clip as string[]).findIndex((clip, i) =>
      !clip ? false : kind === 'less' ? r.heard.less[i] === 1 : !r.heard.less[i] && r.heard.band[i] === 4 && r.heard.lo[i] === 2 && r.heard.hi[i] === 4,
    );
    return r.clip[i] as string;
  }, kind);
}

async function openMap(page: Page, query = '') {
  await page.goto('about:blank');
  await page.goto(`./#/map${query}`);
  await expect(page.getByTestId('plot')).toBeVisible();
}

async function sound(page: Page, what: string) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, `${what}: horizontal overflow`).toBeLessThanOrEqual(0);
  // nothing of the heard-as result is clipped by its box or runs off the screen
  const out = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="heard"] *, [data-testid="heard-mini"]')]
      .filter((e) => !e.closest('.sr-only') && e.getBoundingClientRect().width > 0)
      .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 0.5 || e.getBoundingClientRect().left < -0.5).length,
  );
  expect(out, `${what}: off screen`).toBe(0);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((x) => `${x.id}: ${x.nodes[0]?.target}`), what).toEqual([]);
}

async function shot(page: Page, name: string) {
  const dir = process.env.HEARD_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

for (const width of [320, 390, 1280])
  for (const scheme of ['light', 'dark'] as const)
    test(`heard-as at ${width} px, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: width === 1280 ? 800 : 780 });
      const phone = width < 640;
      const tag = `${width}-${scheme}`;
      await start(page, 'on');
      const ranged = await voice(page, 'range');
      const less = await voice(page, 'less');

      await openMap(page, `?voice=${ranged}`);
      const heard = page.getByTestId('heard');
      await expect(heard).toBeVisible();
      if (phone) {
        await expect(heard.locator('.sr-only')).toHaveText(/^Heard as: Feminine, one take: either way to feminine\. You: .+\.$/);
        await expect(heard).toContainText('· you:');
      } else {
        await expect(heard.getByTestId('heard-steps')).toHaveAccessibleName(/^One take: either way to feminine\. You: .+\.$/);
        await expect(page.getByTestId('heard-you')).toBeVisible();
        await heard.scrollIntoViewIfNeeded();
      }
      await shot(page, `inspector-${tag}`);
      await sound(page, 'voice');

      await openMap(page, `?voice=${less}`);
      await expect(page.getByTestId('heard')).toContainText('Less certain');
      if (!phone) await page.getByTestId('heard').scrollIntoViewIfNeeded();
      await shot(page, `less-${tag}`);
      await sound(page, 'less certain');

      await openMap(page);
      const labels = page.getByRole('button', { name: 'Gender labels' });
      await labels.click();
      // keyboard: the chip comes right after "Gender labels" and toggles with Space
      await labels.focus();
      await page.keyboard.press('Tab');
      const chip = page.getByRole('button', { name: /Heard in between/ });
      await expect(chip).toBeFocused();
      await page.keyboard.press('Space');
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('map-between').locator('circle').first()).toBeAttached();
      await shot(page, `between-${tag}`);
      await sound(page, 'heard in between');

      await page.getByRole('button', { name: 'List', exact: true }).click();
      const list = page.getByTestId('map-list');
      await expect(list.getByTestId('heard-mini').first()).toBeVisible();
      // the table's column header says "Heard as"; only the narrow list's rows repeat it
      if (await list.locator('table').count()) {
        await expect(list.getByRole('columnheader', { name: 'Heard as' })).toBeVisible();
        await expect(list.locator('tbody')).not.toContainText('Heard as');
      } else await expect(list).toContainText('Heard as: ');
      await list.scrollIntoViewIfNeeded();
      // every band name stays inside its row list
      const edge = (await list.boundingBox())!;
      for (const el of await list.getByTestId('heard-mini').locator('xpath=following-sibling::span').all()) {
        const b = (await el.boundingBox())!;
        expect(b.x + b.width).toBeLessThanOrEqual(edge.x + edge.width - 8);
      }
      await shot(page, `list-${tag}`);
      await sound(page, 'list');

      await page.goto(`./#/session/${SESSION.id}`);
      const card = page.getByTestId('perception-card');
      await expect(card.getByTestId('heard-steps')).toHaveAccessibleName(/^Band 4 of 5\. One take: .+\.$/);
      await card.scrollIntoViewIfNeeded();
      await sound(page, 'result card');
      const dir = process.env.HEARD_SHOTS;
      if (dir) await card.screenshot({ path: `${dir}/card-${tag}.png` });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      // the step names stay inside the card
      const box = (await card.boundingBox())!;
      for (const el of await card.locator('[data-testid="heard-steps"] .sl:visible, [data-testid="heard-key"] span').all()) {
        const b = (await el.boundingBox())!;
        expect(b.x).toBeGreaterThanOrEqual(box.x);
        expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);
      }
    });

test('the "Heard as" column fits a 1920 px screen with every other column, in a wide font too', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await start(page, 'on');
  // a goal adds the Favourite column: the widest the table gets
  await page.evaluate(() =>
    localStorage.setItem('vocalotl-goal', JSON.stringify({ v: 1, id: 'g1', name: 'Goal', start: 'mix', baseId: null, obj: { f0: { o: 'keep' }, p90: { o: 'ignore' }, var: { o: 'keep' }, sc: { o: 'keep' } }, favs: [], updatedAt: 1 })),
  );
  await openMap(page);
  // the CI runner's system font, much wider than Inter
  await page.evaluate(() => document.documentElement.style.setProperty('--font-sans', '"DejaVu Sans"'));
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(page.getByRole('columnheader', { name: 'Favourite' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Heard as' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Label' })).toBeVisible();
  await shot(page, 'table-1920-light');
  await sound(page, 'table');
});

for (const width of [390, 1280])
  test(`a hidden estimate is hidden on the map too, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await start(page, 'off');
    const ranged = await voice(page, 'range');
    await openMap(page, `?voice=${ranged}`);
    const none = async () => {
      await expect(page.getByTestId('heard')).toHaveCount(0);
      await expect(page.getByTestId('heard-mini')).toHaveCount(0);
      // text, accessible names and testids alike
      expect(await page.locator('#app, body').first().innerHTML()).not.toMatch(/heard|one take/i);
    };
    await expect(page.getByTestId('inspector')).toBeVisible();
    await none();
    await page.getByRole('button', { name: 'Gender labels' }).click();
    await expect(page.getByRole('button', { name: /Heard in between/ })).toHaveCount(0);
    await none();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(page.getByTestId('map-list')).toBeVisible();
    await none();
  });
