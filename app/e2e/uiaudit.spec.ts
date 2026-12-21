import { expect, test, type Page } from '@playwright/test';

// UI audit 2026-12-21 (docs/qa/ui-audit-2026-12-21.md): layout and hover regressions the owner saw on the Practice cards and
// the drill's Aim panel. Synthetic data only. Screenshots go to UIAUDIT_SHOTS when it is set (for the audit's contact sheet).
const SHOTS = process.env.UIAUDIT_SHOTS;
const DAY = 86_400_000;

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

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
          createdAt: new Date(Date.now() - (f0s.length - i) * DAY).toISOString(),
          source: 'file',
          passage: 'rainbow',
          device: { userAgent: 'seed', sampleRate: 16000 },
          appVersion: '0.1.0',
          methodVersion: 2,
          result: {
            cues: { f0MedianHz: f0, f0MedianCi: [f0 - 4, f0 + 4], f0P90Hz: f0 * 1.3, f0SdSt: 3, f0VoicedSeconds: 25, scale: 1, scaleCi: [0.98, 1.02], ceilingHz: 5000, vowelTokens: 50 },
            passage: { durationS: 60, wordsInScript: 100, wordsFound: 100, garbageFrac: 0, creakFrac: 0, vowelConfMean: 0.9, vowelIntervals: 60, vowelTokens: 50, snrDb: 30, clipFrac: 0 },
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
}

const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const scheme of ['light', 'dark'] as const)
  for (const [w, h] of [
    [1280, 800],
    [1440, 900],
    [1920, 1080],
    [390, 844],
  ])
    test(`Practice drill cards at ${w} px, ${scheme}: icon on top with the title, two-line titles, whole chips, rows line up`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('./#/practice');
      const cards = page.locator('.pcard');
      await expect(cards).toHaveCount(3);
      await shot(page, `practice-${w}-${scheme}`);
      expect(await noOverflow(page)).toBeLessThanOrEqual(0);
      const info = await cards.evaluateAll((els) =>
        els.map((c) => {
          const r = (e: Element | null) => e!.getBoundingClientRect();
          const ic = r(c.querySelector('.ic'));
          const h3 = c.querySelector('h3')!;
          const lh = parseFloat(getComputedStyle(h3).lineHeight);
          return {
            top: Math.round(r(c).top),
            icTop: ic.top,
            h3Top: r(h3).top,
            titleLines: Math.round(r(h3).height / lh),
            textTop: r(c.querySelector('p')).top,
            chipsTop: r(c.querySelector('.chips')).top,
            btnTop: r(c.querySelector('a.btn')).top,
            right: r(c).right,
            chips: Array.from(c.querySelectorAll('.objtag')).map((t) => ({
              h: r(t).height,
              svgW: r(t.querySelector('svg')).width,
            })),
          };
        }),
      );
      for (const c of info) {
        expect(c.titleLines, 'a title is at most 2 lines').toBeLessThanOrEqual(2);
        if (w < 1100) expect(Math.abs(c.icTop - c.h3Top), 'icon and title share a top edge').toBeLessThanOrEqual(8);
        else expect(c.h3Top - c.icTop, 'the icon sits above the title, never centred against it').toBeGreaterThanOrEqual(40);
        expect(c.right).toBeLessThanOrEqual(w);
        for (const t of c.chips) {
          expect(t.svgW, 'the icon in a chip keeps its size').toBeGreaterThanOrEqual(12);
          expect(t.h, 'a chip is one or two lines, not a tall pill').toBeLessThanOrEqual(46);
        }
      }
      if (w >= 1100) expect(info.every((c) => c.top === info[0].top), 'three cards side by side').toBe(true);
      if (info.every((c) => c.top === info[0].top)) // side by side
        for (const k of ['icTop', 'textTop', 'chipsTop', 'btnTop'] as const)
          expect(new Set(info.map((c) => Math.round(c[k]))).size, `${k} is the same in every card`).toBe(1);
    });

test('Keep starts from a sensible range: the pitch drill with no sessions', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('./#/practice/drill/pitch');
  await shot(page, 'drill-aim-before-keep');
  await page.getByTestId('aim-keep').click();
  const lo = Number(await page.locator('#aim-lo').inputValue());
  const hi = Number(await page.locator('#aim-hi').inputValue());
  expect(lo).toBeGreaterThanOrEqual(80);
  expect(hi).toBeLessThanOrEqual(400);
  expect(hi - lo, 'two thumbs a clear distance apart').toBeGreaterThanOrEqual(12);
  const thumbs = await page.locator('.slider2 input[type=range]').evaluateAll((els) => els.map((e) => Number((e as HTMLInputElement).value)));
  expect(thumbs[1] - thumbs[0]).toBeGreaterThanOrEqual(12);
  await shot(page, 'drill-aim-keep');
});

test('Lower, then Keep, from a very low last pitch (80 Hz) is not a collapsed 78 to 80 Hz range', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page, [80]);
  await page.goto('./#/practice/drill/pitch');
  await page.getByTestId('aim-lower').click();
  await page.getByTestId('aim-keep').click();
  const lo = Number(await page.locator('#aim-lo').inputValue());
  const hi = Number(await page.locator('#aim-hi').inputValue());
  expect(lo).toBeGreaterThanOrEqual(80);
  expect(hi - lo).toBeGreaterThanOrEqual(12);
  await shot(page, 'drill-aim-keep-low');
});

for (const scheme of ['light', 'dark'] as const)
  test(`Drill Aim panel, ${scheme}: the label lines up with its control, the number and Hz share a line`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('./#/practice/drill/pitch');
    await page.getByTestId('aim-keep').click();
    const g = await page.evaluate(() => {
      const r = (e: Element | null) => e!.getBoundingClientRect();
      const nm = r(document.querySelector('.aimrow .nm'));
      const radios = r(document.querySelector('.aimrow .obj'));
      const input = r(document.querySelector('.numin input'));
      const unit = r(document.querySelector('.numin .u'));
      return {
        nmMid: nm.top + nm.height / 2,
        radiosMid: radios.top + radios.height / 2,
        inMid: input.top + input.height / 2,
        unitMid: unit.top + unit.height / 2,
        ctlLeft: r(document.querySelector('.aimrow .ctl')).left,
        nmLeft: nm.left,
      };
    });
    expect(Math.abs(g.nmMid - g.radiosMid), 'the label sits beside the Raise/Lower/Keep/Explore row').toBeLessThanOrEqual(6);
    expect(Math.abs(g.inMid - g.unitMid), 'the number and "Hz" are on one line').toBeLessThanOrEqual(2);
    expect(g.ctlLeft - g.nmLeft, 'the label column is not a huge indent').toBeLessThanOrEqual(190);
    await shot(page, `drill-aim-${scheme}`);
  });

// "No hover response on things that are not clickable" (owner, 2026-12-21).
const INTERACTIVE = 'button,a[href],input,select,textarea,summary,label,[role=button],[role=radio],[role=tab],[role=switch],[role=checkbox],[role=link],[role=slider],[role=menuitem],[role=application],[tabindex]:not([tabindex="-1"])';

async function hoverAudit(page: Page, where: string) {
  const targets = await page.evaluate((sel) => {
    const out: number[] = [];
    document.querySelectorAll('body *').forEach((e, i) => {
      if (e.closest(sel) || e.closest('svg') || e.closest('[aria-hidden=true]')) return;
      const r = e.getBoundingClientRect();
      // a row or card whose link or button is stretched over it (by its own size or by ::after) is clickable as a whole, and so is what it holds
      const stretched = (x: Element) =>
        Array.from(x.querySelectorAll(sel)).some((d) => {
          const q = d.getBoundingClientRect();
          const xr = x.getBoundingClientRect();
          return q.width * q.height >= 0.6 * xr.width * xr.height || (getComputedStyle(d, '::after').position === 'absolute' && (d as HTMLElement).offsetParent === x);
        });
      for (let p: Element | null = e; p && p !== document.body; p = p.parentElement) if (stretched(p)) return;
      const cs = getComputedStyle(e);
      if (r.width < 24 || r.height < 24 || cs.visibility === 'hidden' || cs.display === 'none') return;
      const boxed = cs.boxShadow !== 'none' || cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(cs.borderTopWidth) > 0;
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
    const read = () => loc.evaluate((e) => { const c = getComputedStyle(e); return [c.transform, c.boxShadow, c.backgroundColor, c.borderTopColor, c.color, c.filter, c.opacity, c.cursor].join('|'); });
    await page.mouse.move(2, 2);
    await page.waitForTimeout(250);
    const before = await read();
    await page.mouse.move(box.x + Math.min(20, box.width / 2), box.y + Math.min(20, box.height / 2)); // inside the rounded corner
    await page.waitForTimeout(250);
    const after = await read();
    if (before !== after) bad.push(`${where} ${await loc.evaluate((e) => e.tagName + '.' + e.className)}: ${before} -> ${after}`);
  }
  expect(bad).toEqual([]);
  // nothing that is not interactive shows a pointer
  const ptr = await page.evaluate((sel) => {
    const out: string[] = [];
    document.querySelectorAll('body *').forEach((e) => {
      if (e.closest(sel) || e.closest('svg')) return;
      const r = e.getBoundingClientRect();
      if (r.width && r.height && getComputedStyle(e).cursor === 'pointer') out.push(e.tagName + '.' + e.className);
    });
    return out;
  }, INTERACTIVE);
  expect(ptr, `${where}: cursor:pointer on something that is not clickable`).toEqual([]);
}

test('no hover response on cards, tiles and chips that are not clickable (Practice, Home, Progress, Settings, a session)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page, [170, 175, 180, 185, 190]);
  for (const hash of ['#/practice', '#/', '#/progress', '#/settings', '#/session/u4', '#/perception', '#/practice/drill/pitch']) {
    await page.goto('./' + hash);
    await page.waitForTimeout(700);
    await hoverAudit(page, hash);
  }
});
