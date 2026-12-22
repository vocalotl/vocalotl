import { expect, test, type Page } from '@playwright/test';

// UI sweep 2 (docs/qa/ui-audit-2026-12-21.md, "Sweep 2"): layout faults found in the light and dark sweep at five widths.
// Each test measures the layout the approved mockup shows. Synthetic data only: ten sessions over four passages, one
// on another microphone, one too noisy for resonance, and a goal with a long name.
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
        lines: Math.round(e.getBoundingClientRect().height / lh),
      };
    }),
  );

const box = async (page: Page, sel: string) =>
  (await page.locator(sel).first().boundingBox())!;
const mid = (b: { y: number; height: number }) => b.y + b.height / 2;

for (const scheme of ['light', 'dark'] as const) {
  test(`Settings, 390 px, ${scheme}: the perception switch stays at the end of its label's row`, async ({ page }) => {
    await seed(page, 390, 844, scheme, 1);
    await go(page, '#/settings');
    const t = await box(
      page,
      '[data-testid=perception-settings] .srow:has([data-testid=perception-switch]) .t',
    );
    const sw = await box(page, '[data-testid=perception-switch]');
    expect(sw.x).toBeGreaterThanOrEqual(t.x + t.width - 1);
    expect(Math.abs(mid(sw) - mid(t))).toBeLessThanOrEqual(2);
  });

  for (const w of [390, 412])
    test(`Progress, ${w} px, ${scheme}: every session date is on one line`, async ({ page }) => {
      await seed(page, w, 900, scheme);
      await go(page, '#/progress');
      const ds = await lines(page, '.main-t');
      expect(ds.length).toBe(10);
      for (const d of ds) expect(d, d.text).toMatchObject({ lines: 1 });
    });

  test(`Map list, 390 px, ${scheme}: rows keep their width, "108 % female" has its space, no range breaks`, async ({ page }) => {
    await seed(page, 390, 844, scheme);
    await go(page, '#/map');
    await page.getByRole('button', { name: /^List/ }).first().click();
    const rows = page.getByTestId('list-row');
    await expect(rows.first()).toBeVisible();
    const info = await rows.evaluateAll((els) =>
      els.map((r) => {
        const body = r.querySelector('.body')!;
        return {
          text: r.querySelector('.main-t')!.textContent!,
          bodyW: body.getBoundingClientRect().width,
          rowW: r.getBoundingClientRect().width,
          // "199 Hz · 108 %" and each 95 % range hold together; where a line breaks depends on the system font
          lines: Array.from(body.querySelectorAll('.nw')).map(
            (c) => c.getClientRects().length,
          ),
        };
      }),
    );
    for (const r of info) {
      expect(r.text).toMatch(/% (female|male)/);
      expect(r.bodyW / r.rowW).toBeGreaterThan(0.6);
      expect(r.lines.length).toBe(3);
      expect(
        r.lines.every((n) => n === 1),
        r.text + ' ' + r.lines.join(','),
      ).toBe(true);
    }
  });

  for (const [w, h] of [
    [768, 1024],
    [1280, 800],
    [1440, 900],
    [1920, 1080],
  ])
    test(`Map list, ${w} px, ${scheme}: every column and the show-on-map button inside the card`, async ({ page }) => {
      await seed(page, w, h, scheme);
      await go(page, '#/map');
      await page.getByRole('button', { name: /^List/ }).first().click();
      await expect(page.getByTestId('list-row').first()).toBeVisible();
      const card = await box(page, '[data-testid=map-list]');
      const btns = await page
        .getByRole('button', { name: /on the map$/ })
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right));
      expect(btns.length).toBeGreaterThan(0);
      for (const r of btns)
        expect(r).toBeLessThanOrEqual(card.x + card.width + 0.5);
      const over = await page
        .getByTestId('map-list')
        .evaluate((s) => s.scrollWidth - s.clientWidth);
      expect(over).toBeLessThanOrEqual(0);
      if (w === 1920)
        await expect(
          page.locator('[data-testid=map-list] table'),
        ).toBeVisible();
    });

  test(`Rail, 768 px, ${scheme}: Record is the mic icon alone, nothing clipped`, async ({ page }) => {
    await seed(page, 768, 1024, scheme, 1);
    await go(page, '#/');
    const rec = page.locator('nav .btn-record').first();
    await expect(rec).toBeVisible();
    const r = await rec.evaluate((b) => ({
      over: b.scrollWidth - b.clientWidth,
      icon: b.querySelector('svg')?.getBoundingClientRect().width ?? 0,
      text: Array.from(b.querySelectorAll('*')).some(
        (e) =>
          e.children.length === 0 &&
          e.tagName !== 'svg' &&
          !e.closest('svg') &&
          e.textContent!.trim() &&
          getComputedStyle(e).display !== 'none' &&
          e.getBoundingClientRect().width > 0 &&
          !e.classList.contains('sr-only'),
      ),
    }));
    expect(r.over).toBeLessThanOrEqual(0);
    expect(r.icon).toBeGreaterThan(0);
    expect(r.text).toBe(false);
  });

  test(`Session, 390 px, ${scheme}: the "not measured" dash sits on the first line, the Not compared reason starts under the words`, async ({ page }) => {
    await seed(page, 390, 844, scheme);
    await go(page, '#/session/s3');
    const miss = page.getByTestId('perception-missing').first();
    await expect(miss).toBeVisible();
    const m = await miss.evaluate((p) => {
      const ic = p.querySelector('svg')!.getBoundingClientRect();
      const t = p.querySelector('span') ?? p;
      const lh = parseFloat(getComputedStyle(t).lineHeight);
      return {
        ic: ic.top + ic.height / 2,
        first: t.getBoundingClientRect().top + lh / 2,
        lines: Math.round(t.getBoundingClientRect().height / lh),
      };
    });
    expect(Math.abs(m.ic - m.first), JSON.stringify(m)).toBeLessThanOrEqual(2);
    // the reason's text (inside its padding) starts where "Not compared" starts
    const x = await page.getByTestId('compare-nocomp').evaluate((m) => {
      const why = m.querySelector('.muted')!;
      return {
        b: m.querySelector('b')!.getBoundingClientRect().left,
        why:
          why.getBoundingClientRect().left +
          parseFloat(getComputedStyle(why).paddingLeft),
      };
    });
    expect(Math.abs(x.why - x.b), JSON.stringify(x)).toBeLessThanOrEqual(2);
  });

  for (const [w, h] of [
    [768, 1024],
    [1280, 800],
  ])
    test(`Session, ${w} px, ${scheme}: the menu stays beside Back to Progress, Not compared and its reason on one line`, async ({ page }) => {
      await seed(page, w, h, scheme);
      await go(page, '#/session/s6');
      const back = await box(page, '[data-testid=back-progress]');
      const menu = await box(page, '[data-testid=session-menu]');
      expect(Math.abs(mid(menu) - mid(back))).toBeLessThanOrEqual(2);
      expect(menu.x).toBeGreaterThan(back.x + back.width);
      const nc = page.getByTestId('compare-nocomp');
      const b = (await nc.locator('b').boundingBox())!;
      const why = (await nc.locator('.muted').boundingBox())!;
      expect(Math.abs(mid(why) - mid(b))).toBeLessThanOrEqual(3);
    });

  test(`Session, 1280 px, ${scheme}: closed "Voices near this session" is as tall as its header`, async ({ page }) => {
    await seed(page, 1280, 800, scheme);
    await go(page, '#/session/s8');
    const near = await box(page, '[data-testid=near-voices]');
    const head = await box(page, '[data-testid=near-voices] summary');
    expect(near.height).toBeLessThanOrEqual(head.height + 60);
  });

  for (const [w, h] of [
    [390, 844],
    [1280, 800],
    [1920, 1080],
  ])
    test(`Home goal card, ${w} px, ${scheme}: "165 → 201 Hz" spaced, 95% ranges never break at the dash`, async ({ page }) => {
      await seed(page, w, h, scheme);
      await go(page, '#/');
      const f0 = page.getByTestId('goal-row-f0');
      await expect(f0).toContainText('165 → 201 Hz');
      const rs = await lines(page, '[data-testid=goal-card] .nw');
      expect(rs.length).toBeGreaterThan(0);
      for (const r of rs) expect(r, r.text).toMatchObject({ lines: 1 });
    });

  test(`Evidence, 390 px, ${scheme}: values read from the left and empty cells take no line`, async ({ page }) => {
    await seed(page, 390, 844, scheme, 1);
    await go(page, '#/perception/evidence');
    await expect(page.locator('table.stk').first()).toBeVisible();
    const cells = await page
      .locator('table.stk td.r')
      .evaluateAll((els) =>
        els.map((e) => ({
          align: getComputedStyle(e).textAlign,
          blank: e.textContent!.trim() === '',
          shown: (e as HTMLElement).offsetHeight > 0,
        })),
      );
    expect(cells.some((c) => c.blank)).toBe(true);
    for (const c of cells) {
      expect(c.align).toBe('left');
      if (c.blank) expect(c.shown).toBe(false);
    }
  });
}

for (const [w, h] of [
  [390, 844],
  [412, 915],
  [768, 1024],
  [1280, 800],
  [1920, 1080],
])
  test(`Goal edit, ${w} px: "first session" never breaks between its words`, async ({ page }) => {
    await seed(page, w, h, 'light');
    await go(page, '#/goal/edit');
    const base = page.getByTestId('goal-base');
    await expect(base).toContainText('first');
    const same = await base.evaluate((el) => {
      const t = el.firstChild!;
      const i = t.textContent!.indexOf('first');
      const r = document.createRange();
      r.setStart(t, i);
      r.setEnd(t, t.textContent!.length);
      const rs = Array.from(r.getClientRects());
      return rs.every((x) => Math.abs(x.top - rs[0].top) < 2);
    });
    expect(same).toBe(true);
  });
