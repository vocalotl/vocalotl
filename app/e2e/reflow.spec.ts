// Text at 200 % (WCAG 1.4.4): on every route and state, at 320, 390 and 1280 px, with the app's font and a wide one, the page
// does not scroll sideways, no text or control is cut off, and nothing runs into anything else.
// REFLOW_REPORT=1 lists what is wrong instead of failing; REFLOW_SHOTS=<dir> writes a screenshot of every state, and
// REFLOW_SCALE=100 takes them at normal text size.
import { completeSeeds } from './support/complete';
import { expect, test, type Page } from '@playwright/test';
import { heardSession, SESSION } from './support/heardSeed';
import { overlaps } from './support/overlap';
import { goalOf, session, SIX } from './support/seed';

test.use({ actionTimeout: 20_000 });

const report = !!process.env.REFLOW_REPORT;
const shots = process.env.REFLOW_SHOTS;
const scale = process.env.REFLOW_SCALE ?? '200';
/** The seeded screens read the same on every run, so two screenshots of one state can be compared. */
const NOW = new Date('2026-12-20T12:00:00Z');

/** Text and controls that are off the screen or cut by a box that hides what leaves it. A box that scrolls is not a cut. */
function faults(page: Page) {
  return page.evaluate(() => {
    const out = new Set<string>();
    const W = document.documentElement.clientWidth;
    const over = document.documentElement.scrollWidth - W;
    if (over > 0) out.add(`page scrolls sideways by ${over} px`);
    const name = (e: Element) => {
      const cls = e
        .getAttribute('class')
        ?.split(' ')
        .find((c) => !c.startsWith('svelte-'));
      return `${e.tagName.toLowerCase()}${cls ? `.${cls}` : ''}`;
    };
    // words kept for screen readers only (.sr-only, or a label clipped away the same way on a narrow screen)
    const unseen = (e: Element | null): boolean =>
      !!e &&
      (getComputedStyle(e).clipPath === 'inset(50%)' ||
        unseen(e.parentElement));
    const shown = (e: Element) =>
      !e.closest('.sr-only, [hidden], [inert]') &&
      !unseen(e) &&
      e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const check = (what: string, r: DOMRect, from: Element | null) => {
      if (!r.width || !r.height) return;
      let [left, right] = [r.left, r.right];
      let scrolls = false;
      for (
        let p = from;
        p && p !== document.documentElement;
        p = p.parentElement
      ) {
        const s = getComputedStyle(p);
        const b = p.getBoundingClientRect();
        if (/auto|scroll/.test(s.overflowX)) {
          // reachable by scrolling this box; from here on the box itself is what has to fit
          scrolls = true;
          [left, right] = [Math.max(left, b.left), Math.min(right, b.right)];
        } else if (p.matches('svg[data-testid="plot"]')) {
          // the map pans and zooms: what is outside its window is reached by moving it, not by scrolling the page
          return;
        } else if (
          s.overflowX !== 'visible' &&
          p !== document.body &&
          !scrolls
        ) {
          const cut = Math.round(Math.max(b.left - left, right - b.right));
          if (cut > 1) out.add(`${what} cut by ${cut} px in ${name(p)}`);
        }
        if (/hidden|clip/.test(s.overflowY) && p !== document.body) {
          const cut = Math.round(Math.max(b.top - r.top, r.bottom - b.bottom));
          if (cut > r.height / 4)
            out.add(
              `${what} cut by ${cut} px at the top or bottom of ${name(p)}`,
            );
        }
        if (s.position === 'fixed') break;
      }
      const off = Math.round(Math.max(-left, right - W));
      if (off > 1) out.add(`${what} is ${off} px off the screen`);
    };
    // a dialog or a panel that has to be scrolled sideways
    for (const e of document.querySelectorAll(
      '[role="dialog"], [role="alertdialog"], main, aside',
    ))
      if (
        shown(e) &&
        /auto|scroll/.test(getComputedStyle(e).overflowX) &&
        e.scrollWidth - e.clientWidth > 1
      )
        out.add(
          `${name(e)} scrolls sideways by ${e.scrollWidth - e.clientWidth} px`,
        );
    // the end of the page can be scrolled clear of the bars fixed to the bottom of the screen
    const bars = [...document.querySelectorAll('nav, section, div')].filter(
      (e) => {
        const r = e.getBoundingClientRect();
        return (
          getComputedStyle(e).position === 'fixed' &&
          r.height > 20 &&
          r.width > W / 2 &&
          Math.abs(r.bottom - innerHeight) < 2 &&
          r.top > 0
        );
      },
    );
    const main = document.querySelector('main');
    if (
      bars.length &&
      main &&
      !document.querySelector('[role="dialog"], [role="alertdialog"]')
    ) {
      const y = scrollY;
      scrollTo(0, document.documentElement.scrollHeight);
      const top = Math.min(...bars.map((b) => b.getBoundingClientRect().top));
      const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      // a fixed panel that scrolls (the map's sheet on a phone) has its own end, which must come clear too
      const panelOf = (el: Element) => {
        for (let p: Element | null = el; p && p !== main; p = p.parentElement) {
          const s = getComputedStyle(p);
          if (s.position === 'fixed' && /auto|scroll/.test(s.overflowY))
            return p;
        }
        return null;
      };
      const panels = new Map<Element, number>();
      for (const el of main.querySelectorAll('*')) {
        const p = panelOf(el);
        if (p && !panels.has(p)) {
          panels.set(p, p.scrollTop);
          p.scrollTop = p.scrollHeight;
        }
      }
      let under = 0;
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const el = n.parentElement!;
        if (
          !n.textContent!.trim() ||
          !shown(el) ||
          bars.some((b) => b.contains(el))
        )
          continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects())
          if (r.height) under = Math.max(under, Math.round(r.bottom - top));
      }
      for (const [p, at] of panels) p.scrollTop = at;
      scrollTo(0, y);
      if (under > 2)
        out.add(`the end of the page stays ${under} px under the bottom bar`);
    }
    // text printed on text, in one layer (a fixed bar or a popup over the page is meant to cover it)
    const layer = (e: Element | null): Element | null => {
      for (; e; e = e.parentElement)
        if (
          e.matches('.pop') ||
          /fixed|sticky/.test(getComputedStyle(e).position)
        )
          return e;
      return null;
    };
    const printed: { text: string; r: DOMRect; in: Element | null }[] = [];
    const print = (text: string, r: DOMRect, el: Element) => {
      // what a box scrolls or clips away is not seen
      for (
        let p = el.parentElement;
        p && p !== document.body;
        p = p.parentElement
      ) {
        const s = getComputedStyle(p);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const b = p.getBoundingClientRect();
        if (
          r.right <= b.left ||
          r.left >= b.right ||
          r.bottom <= b.top ||
          r.top >= b.bottom
        )
          return;
      }
      const at = layer(el);
      for (const o of printed) {
        const x = Math.min(r.right, o.r.right) - Math.max(r.left, o.r.left);
        const y = Math.min(r.bottom, o.r.bottom) - Math.max(r.top, o.r.top);
        // lines set close touch at their edges: half a line is print on print
        if (o.in === at && x > 1 && y > Math.min(r.height, o.r.height) / 2)
          out.add(
            `text "${text.slice(0, 30)}" is printed on "${o.text.slice(0, 30)}"`,
          );
      }
      printed.push({ text, r, in: at });
    };
    const texts = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    for (let n = texts.nextNode(); n; n = texts.nextNode()) {
      const el = n.parentElement!;
      const text = n.textContent!.trim();
      if (!text || el.closest('noscript, script, style, title') || !shown(el))
        continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      // a word cut in two (an address may break anywhere: it has no words)
      if (!el.closest('svg'))
        for (const m of n.textContent!.matchAll(
          /[^\s\-\u2010\u2013\u2014/]+/g,
        )) {
          if (/\w\.\w+\.|:\/\//.test(m[0]) || el.closest('a[href^="http"]'))
            continue;
          const word = document.createRange();
          word.setStart(n, m.index);
          word.setEnd(n, m.index + m[0].length);
          const lines = new Set(
            [...word.getClientRects()]
              .filter((r) => r.width > 1)
              .map((r) => Math.round(r.top)),
          );
          if (lines.size > 1) out.add(`the word "${m[0]}" is broken`);
        }
      for (const r of range.getClientRects()) {
        check(`text "${text.slice(0, 30)}"`, r, el);
        if (r.width && r.height && !el.closest('svg')) print(text, r, el);
      }
    }
    for (const e of document.querySelectorAll(
      'button, a[href], input:not([type="file"]), select, [role="img"]',
    ))
      if (shown(e))
        check(
          `${name(e)} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}"`,
          e.getBoundingClientRect(),
          e.parentElement,
        );
    return [...out];
  });
}

type Found = Map<string, string[]>;
async function look(page: Page, found: Found, state: string, tag: string) {
  await page.waitForTimeout(400);
  if (shots)
    await page.screenshot({
      path: `${shots}/${state}-${tag}.png`,
      fullPage: true,
      animations: 'disabled',
    });
  if (scale !== '200') return;
  const bad = [
    ...(await faults(page)),
    ...(await overlaps(page.locator('body'), '.favstar, .you, .trailline')),
  ];
  if (bad.length) found.set(state, bad);
}

async function visit(page: Page, hash: string) {
  await page.goto('about:blank');
  await page.goto(`./${hash}`);
  await expect(page.locator('main, .live, .app').first()).toBeVisible();
}

async function store(
  page: Page,
  sessions: object[],
  local: Record<string, string>,
) {
  await page.goto('./');
  await expect(page.getByTestId('start-mic')).toBeVisible();
  await page.evaluate(
    async ({ sessions, local }) => {
      for (const [k, v] of Object.entries(local)) localStorage.setItem(k, v);
      const open = indexedDB.open('vocalotl');
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        open.onsuccess = () => ok(open.result);
        open.onerror = () => fail(open.error);
      });
      const tx = db.transaction('sessions', 'readwrite');
      for (const s of sessions) tx.objectStore('sessions').put(s);
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    },
    { sessions, local },
  );
  await completeSeeds(page);
}

const open = (page: Page) =>
  page.evaluate(() =>
    document.querySelectorAll('details').forEach((d) => (d.open = true)),
  );

async function seeded(page: Page, found: Found, tag: string) {
  await page.clock.setFixedTime(NOW);
  const list = [
    ...SIX.map((s) => ({
      ...session(s),
      createdAt: new Date(NOW.getTime() - s.daysAgo * 86_400_000).toISOString(),
    })),
    heardSession(NOW.toISOString()),
  ];
  await store(page, list, {});
  const voice = await page.evaluate(async () => {
    const r = await (await fetch('./data/voices.json')).json();
    return (r.clip as string[]).find(
      (c, i) => c && !r.heard.less[i] && r.heard.lo[i] >= 0.3,
    ) as string;
  });
  const shot = async (
    state: string,
    hash: string,
    then?: () => Promise<unknown>,
  ) => {
    await visit(page, hash);
    await then?.();
    await look(page, found, state, tag);
  };
  await shot('invite', `#/session/${SESSION.id}`);
  await page.evaluate(
    (g) => {
      localStorage.setItem('vocalotl-perception', 'on');
      localStorage.setItem('vocalotl-goal', g);
    },
    JSON.stringify(
      goalOf(
        'mix',
        {
          f0: { o: 'target', lo: 175, hi: 215 },
          sc: { o: 'target', lo: 1.05, hi: 1.15 },
        },
        [voice],
        'a',
      ),
    ),
  );
  await shot('home', '#/');
  await shot('progress', '#/progress');
  await shot('progress-open', '#/progress', () => open(page));
  // a phone has no row menu in the list
  if (page.viewportSize()!.width >= 640)
    await shot('progress-menu', '#/progress', () =>
      page.locator('[data-testid="row-menu"]:visible').first().click(),
    );
  await shot('session', `#/session/${SESSION.id}`);
  await shot('session-open', `#/session/${SESSION.id}`, async () => {
    await page
      .getByTestId('checks-chip')
      .click({ timeout: 2000 })
      .catch(() => {});
    await open(page);
  });
  await shot('session-menu', `#/session/${SESSION.id}`, () =>
    page.getByTestId('perception-menu').click(),
  );
  await shot('session-older', '#/session/f');
  await shot('session-delete', `#/session/${SESSION.id}`, async () => {
    await page.getByTestId('session-menu').click();
    await page.getByTestId('delete-this-session').click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
  });
  await shot('hide-estimate', `#/session/${SESSION.id}`, async () => {
    await page.getByTestId('perception-menu').click();
    await page.getByTestId('perception-menu-hide').click();
    await expect(page.getByTestId('perception-hide-dialog')).toBeVisible();
  });
  await shot('map', '#/map');
  await shot('map-voice', `#/map?voice=${voice}`, () =>
    expect(page.getByTestId('heard')).toBeVisible(),
  );
  await shot('map-session', '#/map?session=f');
  await shot('map-unlabelled', '#/map', () =>
    page.getByRole('button', { name: 'Gender labels' }).click(),
  );
  await shot('map-list', '#/map', () =>
    page.getByRole('button', { name: 'List', exact: true }).click(),
  );
  await shot('goal', '#/goal');
  await shot('goal-edit', '#/goal/edit');
  await shot('goal-start-point', '#/goal/edit', async () => {
    await page.getByTestId('goal-base-change').click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
  await shot('goal-remove', '#/goal/edit', async () => {
    await page.getByTestId('goal-remove').click();
    await expect(page.getByTestId('goal-remove-dialog')).toBeVisible();
  });
  await shot('goal-compare', '#/goal/compare');
  await shot('settings', '#/settings');
  await shot('settings-delete', '#/settings', () =>
    page.getByTestId('delete-everything').click(),
  );
  await shot('perception', `#/perception?session=${SESSION.id}`);
  await shot('perception-open', `#/perception?session=${SESSION.id}`, () =>
    open(page),
  );
  for (const sub of [
    '',
    '/heard-as',
    '/pitch',
    '/resonance',
    '/weight-and-breathiness',
    '/live',
    '/references',
  ])
    await shot(`accuracy${sub}`, `#/accuracy${sub}`);
  // too much noise: resonance and breathiness are "Not compared", with the reason
  const noisy = session(
    { ...SIX[0], id: 'noisy', daysAgo: 1, breath: 14 },
    NOW.getTime(),
  );
  await store(
    page,
    [
      {
        ...noisy,
        result: {
          ...noisy.result,
          passage: { ...noisy.result.passage, snrDb: 17 },
          quality: {
            excluded: { scale: 'noise', breath: 'noise' },
            notes: [],
          },
        },
      },
    ],
    {},
  );
  await shot('session-noisy', '#/session/noisy', () =>
    expect(page.getByTestId('vq-breath-excluded')).toBeVisible(),
  );
  await shot('live', '#/live');
  await shot('live-target', '#/live', () =>
    page.getByTestId('target-chip').click(),
  );
  await shot('live-hear', '#/live', () => page.getByTestId('hear-btn').click());
}

/** The screens of a first visit, of a take and of the microphone. */
async function moving(page: Page, found: Found, tag: string) {
  const step = (state: string) => look(page, found, state, tag);
  await page.goto('./');
  await expect(page.getByTestId('start-mic')).toBeVisible();
  await step('home-first');
  await visit(page, '#/progress');
  await step('progress-empty');
  await page.goto('./');
  await page.evaluate(() => localStorage.removeItem('vocalotl-storage'));
  await page.reload();
  await page.getByTestId('start-mic').click();
  await expect(page.getByTestId('first-use-continue')).toBeVisible();
  await step('first-use');
  await page.getByTestId('first-use-continue').click();
  await expect(page.getByTestId('phase')).toBeVisible();
  await step('sound-check');
  await expect(page.getByTestId('check-result')).toBeVisible({
    timeout: 40_000,
  });
  await step('check-result');
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('passage')).toBeVisible();
  await step('passage');
  await page.getByTestId('start-reading').click();
  await expect(page.getByTestId('stop-reading')).toBeVisible();
  await page.waitForTimeout(6000);
  await step('recording');
  await page.getByTestId('stop-reading').click();
  await step('analysing');
  await expect(
    page.getByTestId('pitch').or(page.getByTestId('not-saved')),
  ).toBeVisible({ timeout: 90_000 });
  await step('result');
  await visit(page, '#/live');
  await page
    .getByRole('button', { name: /^Start/ })
    .first()
    .click();
  await page.waitForTimeout(3000);
  await step('live-running');
  await page
    .getByRole('button', { name: /^Stop/ })
    .first()
    .click({ timeout: 5000 })
    .catch(() => {});
  await step('live-stopped');
  await visit(page, '#/');
  // one second of near silence: a take that is not saved
  const silent = Buffer.alloc(44 + 32_000);
  silent.write('RIFF', 0);
  silent.writeUInt32LE(36 + 32_000, 4);
  silent.write('WAVEfmt ', 8);
  [16].forEach((n) => silent.writeUInt32LE(n, 16));
  silent.writeUInt16LE(1, 20);
  silent.writeUInt16LE(1, 22);
  silent.writeUInt32LE(16_000, 24);
  silent.writeUInt32LE(32_000, 28);
  silent.writeUInt16LE(2, 32);
  silent.writeUInt16LE(16, 34);
  silent.write('data', 36);
  silent.writeUInt32LE(32_000, 40);
  await page
    .getByTestId('file-input')
    .setInputFiles({
      name: 'silent.wav',
      mimeType: 'audio/wav',
      buffer: silent,
    });
  await expect(page.getByTestId('not-saved')).toBeVisible({ timeout: 90_000 });
  await step('not-saved');
}

for (const width of [320, 390, 1280])
  for (const font of ['app', 'wide'] as const)
    test(`text at ${scale} % at ${width} px, ${font} font: no sideways scroll, nothing cut off`, async ({ page }) => {
      test.setTimeout(600_000);
      await page.setViewportSize({ width, height: width === 1280 ? 800 : 780 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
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
          // as a user's own setting is: there before anything is styled (a rem container query is not asked again)
          set();
          if (!document.documentElement)
            new MutationObserver((_, o) => {
              if (!document.documentElement) return;
              set();
              o.disconnect();
            }).observe(document, { childList: true });
          document.addEventListener('DOMContentLoaded', set);
        },
        { scale, wide: font === 'wide' },
      );
      const tag = `${width}-${font}`;
      const found: Found = new Map();
      await moving(page, found, tag);
      await seeded(page, found, tag);
      const lines = [...found].flatMap(([state, bad]) =>
        bad.map((b) => `${state}: ${b}`),
      );
      if (report) console.log(`REFLOW ${tag}\n${lines.join('\n')}`);
      else expect(lines).toEqual([]);
    });
