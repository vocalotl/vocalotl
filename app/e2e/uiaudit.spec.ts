import { completeSeeds } from './support/complete';
import { expect, test, type Page } from '@playwright/test';

// UI audit 2026-12-21 (docs/qa/ui-audit-2026-12-21.md): hover regressions the owner saw on cards that are not clickable. Synthetic data only.
const DAY = 86_400_000;

async function seed(page: Page, f0s: number[]) {
  await page.goto('./');
  await expect(page.getByTestId('start-mic')).toBeVisible();
  await page.evaluate(
    async ({ f0s, DAY }) => {
      const open = indexedDB.open('vocalotl');
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        open.onsuccess = () => ok(open.result);
        open.onerror = () => fail(open.error);
      });
      const tx = db.transaction('sessions', 'readwrite');
      f0s.forEach((f0, i) => {
        tx.objectStore('sessions').put({
          id: `u${i}`,
          createdAt: new Date(
            Date.now() - (f0s.length - i) * DAY,
          ).toISOString(),
          source: 'file',
          passage: 'rainbow',
          device: { userAgent: 'seed', sampleRate: 16000 },
          appVersion: '0.1.0',
          methodVersion: 2,
          result: {
            cues: {
              f0MedianHz: f0,
              f0MedianCi: [f0 - 4, f0 + 4],
              f0P90Hz: f0 * 1.3,
              f0SdSt: 3,
              f0VoicedSeconds: 25,
              scale: 1,
              scaleCi: [0.98, 1.02],
              ceilingHz: 5000,
              vowelTokens: 50,
            },
            passage: {
              durationS: 60,
              wordsInScript: 100,
              wordsFound: 100,
              garbageFrac: 0,
              creakFrac: 0,
              vowelConfMean: 0.9,
              vowelIntervals: 60,
              vowelTokens: 50,
              snrDb: 30,
              clipFrac: 0,
            },
            checks: { findings: [] },
            flags: [],
          },
        });
      });
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    },
    { f0s, DAY },
  );
  await completeSeeds(page);
}

const INTERACTIVE =
  'button,a[href],input,select,textarea,summary,label,[role=button],[role=radio],[role=tab],[role=switch],[role=checkbox],[role=link],[role=slider],[role=menuitem],[role=application],[tabindex]:not([tabindex="-1"])';

async function hoverAudit(page: Page, where: string) {
  const targets = await page.evaluate((sel) => {
    const out: number[] = [];
    document.querySelectorAll('body *').forEach((e, i) => {
      if (e.closest(sel) || e.closest('svg') || e.closest('[aria-hidden=true]'))
        return;
      const r = e.getBoundingClientRect();
      // a row or card whose link or button is stretched over it (by its own size or by ::after) is clickable as a whole, and so is what it holds
      const stretched = (x: Element) =>
        Array.from(x.querySelectorAll(sel)).some((d) => {
          const q = d.getBoundingClientRect();
          const xr = x.getBoundingClientRect();
          return (
            q.width * q.height >= 0.6 * xr.width * xr.height ||
            (getComputedStyle(d, '::after').position === 'absolute' &&
              (d as HTMLElement).offsetParent === x)
          );
        });
      for (
        let p: Element | null = e;
        p && p !== document.body;
        p = p.parentElement
      )
        if (stretched(p)) return;
      const cs = getComputedStyle(e);
      if (
        r.width < 24 ||
        r.height < 24 ||
        cs.visibility === 'hidden' ||
        cs.display === 'none'
      )
        return;
      const boxed =
        cs.boxShadow !== 'none' ||
        cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
        parseFloat(cs.borderTopWidth) > 0;
      if (boxed) {
        e.setAttribute('data-hv', String(i));
        out.push(i);
      }
    });
    return out;
  }, INTERACTIVE);
  const bad: string[] = [];
  for (const i of targets.slice(0, 80)) {
    const loc = page.locator(`[data-hv="${i}"]`);
    await loc.scrollIntoViewIfNeeded();
    const box = await loc.boundingBox();
    if (!box) continue;
    const read = () =>
      loc.evaluate((e) => {
        const c = getComputedStyle(e);
        return [
          c.transform,
          c.boxShadow,
          c.backgroundColor,
          c.borderTopColor,
          c.color,
          c.filter,
          c.opacity,
          c.cursor,
        ].join('|');
      });
    await page.mouse.move(2, 2);
    await page.waitForTimeout(250);
    const before = await read();
    await page.mouse.move(
      box.x + Math.min(20, box.width / 2),
      box.y + Math.min(20, box.height / 2),
    ); // inside the rounded corner
    await page.waitForTimeout(250);
    const after = await read();
    if (before !== after)
      bad.push(
        `${where} ${await loc.evaluate((e) => e.tagName + '.' + e.className)}: ${before} -> ${after}`,
      );
  }
  expect(bad).toEqual([]);
  // nothing that is not interactive shows a pointer
  const ptr = await page.evaluate((sel) => {
    const out: string[] = [];
    document.querySelectorAll('body *').forEach((e) => {
      if (e.closest(sel) || e.closest('svg')) return;
      const r = e.getBoundingClientRect();
      if (r.width && r.height && getComputedStyle(e).cursor === 'pointer')
        out.push(e.tagName + '.' + e.className);
    });
    return out;
  }, INTERACTIVE);
  expect(
    ptr,
    `${where}: cursor:pointer on something that is not clickable`,
  ).toEqual([]);
}

test('no hover response on cards, tiles and chips that are not clickable (Live, Home, Progress, Settings, a session)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page, [170, 175, 180, 185, 190]);
  for (const hash of [
    '#/live',
    '#/',
    '#/progress',
    '#/settings',
    '#/session/u4',
    '#/perception',
    '#/accuracy',
    '#/accuracy/heard-as',
    '#/accuracy/pitch',
    '#/accuracy/resonance',
    '#/accuracy/weight-and-breathiness',
    '#/accuracy/live',
    '#/accuracy/references',
  ]) {
    await page.goto('./' + hash);
    await page.waitForTimeout(700);
    await hoverAudit(page, hash);
  }
});
