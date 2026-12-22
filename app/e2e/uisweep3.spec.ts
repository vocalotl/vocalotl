import { expect, test, type Page } from '@playwright/test';

// Sweep 2 follow-ups (docs/qa/ui-audit-2026-12-21.md): items B, C, E, F, G and H of the sweep 2 list. Same synthetic
// seeding as uisweep2.spec.ts: ten sessions (storm latest, the other three texts three each), one too noisy for
// resonance (s6), a goal with a long name. Set SWEEP_SHOTS to a folder to save a screenshot of each state.
const DAY = 86_400_000;
const GOAL = {
  v: 1,
  id: 'g1',
  name: 'Warm, relaxed everyday voice for long work calls',
  start: 'mix',
  baseId: null,
  obj: {
    f0: { o: 'target', lo: 185, hi: 215 },
    p90: { o: 'ignore' },
    var: { o: 'keep' },
    sc: { o: 'target', lo: 1.1, hi: 1.2 },
  },
  favs: [],
  updatedAt: 1,
};

function sessions(n: number) {
  const reading = (v: number) => ({
    value: v,
    unit: 'dB',
    usable: 500,
    tier: 'measured',
    suppressed: null,
  });
  const ps = ['rainbow', 'wind', 'bakery'];
  return Array.from({ length: n }, (_, i) => {
    const f0 = 165 + i * 4;
    const sc = 0.94 + i * 0.015;
    const noisy = i === 6;
    return {
      id: `s${i}`,
      createdAt: new Date(
        Date.now() - (n - i) * 4 * DAY - 5 * 3600e3,
      ).toISOString(),
      source: i % 2 ? 'file' : 'microphone',
      fileName:
        i % 2
          ? 'Voice memo recorded in the kitchen on a rainy Tuesday afternoon.wav'
          : undefined,
      passage: i === n - 1 ? 'storm' : ps[i % 3],
      device: {
        userAgent: i === 3 ? 'othermic' : 'seed',
        label:
          i === 3
            ? 'USB Condenser Microphone (2-channel)'
            : 'Built-in Microphone',
        sampleRate: 16000,
      },
      appVersion: '0.1.0',
      methodVersion: 2,
      result: {
        cues: {
          f0MedianHz: f0,
          f0MedianCi: [f0 - 4, f0 + 4],
          f0P90Hz: f0 * 1.3,
          f0SdSt: 3 + (i % 3) * 0.4,
          f0VoicedSeconds: 25,
          scale: sc,
          scaleCi: [sc - 0.02, sc + 0.02],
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
          snrDb: noisy ? 17 : 30,
          clipFrac: 0,
        },
        checks: { findings: [] },
        flags: [],
        quality: noisy
          ? { excluded: { scale: 'noise', breath: 'noise' }, notes: [] }
          : { excluded: {}, notes: [] },
        voice: {
          weight: { h1h2Star: reading(5 + (i % 2)) },
          cpps: { vowels: reading(10 + (i % 3)) },
          conditions: { f0MedianHz: f0, problemFlags: [] },
        },
      },
    };
  });
}

async function seed(
  page: Page,
  w: number,
  h: number,
  scheme: 'light' | 'dark',
  n = 10,
) {
  await page.setViewportSize({ width: w, height: h });
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto('./');
  await expect(page.getByTestId('start-mic').first()).toBeVisible();
  await page.evaluate(
    async ({ list, goal }) => {
      localStorage.setItem('vocalotl-goal', JSON.stringify(goal));
      localStorage.setItem('vocalotl-perception', 'on');
      const open = indexedDB.open('vocalotl');
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        open.onsuccess = () => ok(open.result);
        open.onerror = () => fail(open.error);
      });
      const tx = db.transaction('sessions', 'readwrite');
      for (const s of list) tx.objectStore('sessions').put(s);
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    },
    { list: sessions(n), goal: GOAL },
  );
}

async function go(page: Page, hash: string) {
  await page.goto('./' + hash);
  await page.reload();
}

/** Lines an element's text takes, from its height and line height. */
const lines = (page: Page, sel: string) =>
  page.locator(sel).evaluateAll((els) =>
    els.map((e) => {
      const lh = parseFloat(getComputedStyle(e).lineHeight);
      return {
        text: e.textContent!.trim(),
        short: e.textContent!.trim().length <= (e.tagName === 'TH' ? 24 : 16),
        lines: Math.round(e.getBoundingClientRect().height / lh),
      };
    }),
  );

const box = async (page: Page, sel: string) =>
  (await page.locator(sel).first().boundingBox())!;
const mid = (b: { y: number; height: number }) => b.y + b.height / 2;

import { mkdirSync } from 'node:fs';
const shot = async (page: Page, name: string) => {
  const dir = process.env.SWEEP_SHOTS;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: false });
};

for (const scheme of ['light', 'dark'] as const) {
  test(`B. Session, 390 px, ${scheme}: an excluded Breathiness says "Not compared" once`, async ({ page }) => {
    await seed(page, 390, 844, scheme);
    await go(page, '#/session/s6');
    const row = page.getByTestId('vq-breath');
    await expect(row).toHaveAttribute('data-state', 'excluded');
    await expect(page.getByTestId('vq-breath-excluded')).toContainText(
      'Not compared · Too noisy',
    );
    const n = (await row.innerText()).split('Not compared').length - 1;
    expect(n).toBe(1);
    await row.scrollIntoViewIfNeeded();
    await shot(page, `B-session-390-${scheme}`);
  });

  test(`C. Progress, 390 px, ${scheme}: opens on the text with most sessions when the latest text has one`, async ({ page }) => {
    await seed(page, 390, 844, scheme);
    await go(page, '#/progress');
    await expect(page.getByTestId('passage-filter')).toBeVisible();
    await expect(page.getByTestId('one-session')).toHaveCount(0);
    const pressed = await page
      .getByTestId('passage-filter')
      .locator('button[aria-pressed=true]')
      .getAttribute('data-testid');
    expect(pressed).not.toBe('filter-storm');
    await expect(page.getByTestId('filter-storm')).toHaveAttribute(
      'aria-pressed',
      'false',
    ); // the picker still lists Storm
    await shot(page, `C-progress-390-${scheme}`);
    // picking the text with one session still shows its empty state
    await page.getByTestId('filter-storm').click();
    await expect(page.getByTestId('one-session')).toBeVisible();
  });

  test(`E. Compare voices, 390 px, ${scheme}: the lettered voices on the map do not overlap`, async ({ page }) => {
    await seed(page, 390, 844, scheme);
    await go(page, '#/goal/compare');
    const picks = page.locator('.mapcard svg circle[r="11"]');
    await expect(picks.first()).toBeVisible();
    const pts = await picks.evaluateAll((els) =>
      els.map((e) => ({
        l: e.nextElementSibling?.textContent,
        x: +e.getAttribute('cx')!,
        y: +e.getAttribute('cy')!,
      })),
    );
    expect(pts.length).toBeGreaterThan(3);
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++)
        expect(
          Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y),
          `${pts[i].l} and ${pts[j].l}`,
        ).toBeGreaterThanOrEqual(22);
    await picks.first().scrollIntoViewIfNeeded();
    await shot(page, `E-compare-390-${scheme}`);
  });

  for (const w of [390, 1280])
    test(`F. Home, ${w} px, ${scheme}: the latest card's sliders have Start and Now labels`, async ({ page }) => {
      await seed(page, w, w === 390 ? 844 : 800, scheme);
      await go(page, '#/');
      for (const part of ['f0', 'sc']) {
        const strip = page.getByTestId(`goal-strip-${part}`);
        await expect(strip.getByTestId('strip-start-label')).toHaveText(
          'Start',
        );
        await expect(strip.getByTestId('strip-now-label')).toHaveText('Now');
        const [a, b] = await Promise.all([
          strip.getByTestId('strip-start-label').boundingBox(),
          strip.getByTestId('strip-now-label').boundingBox(),
        ]);
        const sb = (await strip.boundingBox())!;
        for (const l of [a!, b!]) {
          expect(l.x).toBeGreaterThanOrEqual(sb.x - 1);
          expect(l.x + l.width).toBeLessThanOrEqual(sb.x + sb.width + 1);
        }
        expect(
          a!.x + a!.width <= b!.x + 0.5 || b!.x + b!.width <= a!.x + 0.5,
        ).toBe(true);
      }
      await page.locator('.latest').first().scrollIntoViewIfNeeded();
      await shot(page, `F-home-${w}-${scheme}`);
    });

  for (const [w, h] of [
    [390, 844],
    [1280, 800],
  ])
    test(`H. Evidence, ${w} px, ${scheme}: ${w >= 640 ? 'row names and values stay on one line' : 'unchanged'}, nothing overflows`, async ({ page }) => {
      await seed(page, w, h, scheme, 1);
      await go(page, '#/perception/evidence');
      await expect(page.locator('table.stk').first()).toBeVisible();
      const info = await page
        .locator('table.stk tbody th, table.stk tbody td:not(.barc)')
        .evaluateAll((els) =>
          els.map((e) => {
            const rg = document.createRange();
            rg.selectNodeContents(e);
            const tops = new Set(
              Array.from(rg.getClientRects()).map((r) => Math.round(r.top)),
            );
            return {
              text: e.textContent!.trim(),
              short:
                e.textContent!.trim().length <= (e.tagName === 'TH' ? 24 : 16),
              lines: tops.size,
            };
          }),
        );
      expect(info.length).toBeGreaterThan(3);
      if (w >= 640)
        for (const r of info.filter((r) => r.short))
          expect(r.lines, r.text).toBeLessThanOrEqual(1); // long sentence names may wrap
      const over = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(over).toBeLessThanOrEqual(0);
      const tables = await page
        .locator('table.stk')
        .evaluateAll((ts) =>
          ts.map(
            (t) =>
              t.getBoundingClientRect().right -
              t.parentElement!.getBoundingClientRect().right,
          ),
        );
      for (const d of tables) expect(d).toBeLessThanOrEqual(0.5);
      await shot(page, `H-evidence-${w}-${scheme}`);
    });
}

test(`G. Goal start, 390 px: no caption leaves one word alone on its last line`, async ({ page }) => {
  await seed(page, 390, 844, 'light');
  await go(page, '#/goal');
  await expect(page.getByTestId('start-higher')).toBeVisible();
  const caps = await page
    .locator('.g-start .d, .g-start .hint')
    .evaluateAll((els) =>
      els.map((e) => {
        const t = e.firstChild!;
        const txt = t.textContent!;
        const words: { w: string; top: number }[] = [];
        for (const m of txt.matchAll(/\S+/g)) {
          const r = document.createRange();
          r.setStart(t, m.index!);
          r.setEnd(t, m.index! + m[0].length);
          words.push({ w: m[0], top: Math.round(r.getClientRects()[0].top) });
        }
        const last = words[words.length - 1].top;
        return {
          text: txt,
          lines: new Set(words.map((x) => x.top)).size,
          onLast: words.filter((x) => x.top === last).length,
        };
      }),
    );
  expect(caps.length).toBeGreaterThan(5);
  for (const c of caps)
    if (c.lines > 1) expect(c.onLast, c.text).toBeGreaterThanOrEqual(2);
  expect(caps.some((c) => c.lines > 1)).toBe(true);
  await shot(page, 'G-goalstart-390-light');
});
